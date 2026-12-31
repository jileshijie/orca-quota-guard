import { limits, limit, pool, family } from './modelRules'
import { messages, quotaLabel } from './i18n'
import type { GuardSettings, QuotaSnapshot, UsageEntry } from './protocol'

export interface RawSeries {
  windowMinutes?: number
  points?: Array<[number, number, number | null]>
}

export interface RawReadingsFile {
  version?: number
  series?: Record<string, RawSeries>
}

export const DEFAULT_SETTINGS: GuardSettings = {
  modelThresholds: {},
  providerFilter: 'all',
  actionMode: 'block',
  includeSession: true,
  includeWeekly: true,
  pollIntervalSeconds: 60
}

export function normalizeProvider(raw: string): string {
  const lower = raw.toLowerCase()
  if (lower.includes('antigravity') || lower === 'agy' || lower.includes('gemini')) {
    return 'antigravity'
  }
  if (lower.includes('codex') || lower.includes('openai')) return 'codex'
  if (lower.includes('claude') || lower.includes('anthropic')) return 'claude'
  if (lower.includes('copilot')) return 'copilot'
  return lower
}

export function isWindowIncluded(windowName: string, windowMinutes: number | null, settings: GuardSettings): boolean {
  const lower = windowName.toLowerCase()
  const isWeekly = lower.includes('weekly') || (windowMinutes !== null && windowMinutes >= 10000)
  const isSession = lower.includes('session') || lower.includes('5h') || (windowMinutes !== null && windowMinutes > 0 && windowMinutes <= 360)
  if (isWeekly) return settings.includeWeekly
  if (isSession) return settings.includeSession
  return true
}

export function isProviderWatched(provider: string, settings: GuardSettings, targetAgent?: string | null): boolean {
  return (settings.providerFilter === 'all' || provider === settings.providerFilter) &&
    (targetAgent === undefined || (!!targetAgent && provider === normalizeProvider(targetAgent)))
}

export function parseReadings(
  raw: RawReadingsFile,
  settings: GuardSettings,
  readingsPath: string,
  enabled: boolean,
  nowMs: number = Date.now()
): QuotaSnapshot {
  const seriesMap = raw?.series && typeof raw.series === 'object' ? raw.series : {}
  const parsed: UsageEntry[] = []

  for (const [key, series] of Object.entries(seriesMap)) {
    const points = Array.isArray(series?.points) ? series.points : []
    if (points.length === 0) continue
    const last = points[points.length - 1]
    if (!Array.isArray(last) || typeof last[0] !== 'number' || typeof last[1] !== 'number') continue

    const parts = key.split('|')
    // Typical key: local|<provider>|<accountId|default>|<window>
    const provider = normalizeProvider(parts[1] ?? 'unknown')
    const account = parts[2] ?? 'default'
    const windowName = parts[3] ?? 'unknown'
    const windowMinutes = typeof series?.windowMinutes === 'number' ? series.windowMinutes : null
    const usedPercent = Math.max(0, Math.min(100, Math.round(last[1])))
    const remainingPercent = Math.max(0, 100 - usedPercent)
    const sampledAtMs = last[0] * 1000
    const resetAtMs = typeof last[2] === 'number' ? last[2] * 1000 : null

    parsed.push({
      key,
      provider,
      account,
      windowName,
      windowMinutes,
      usedPercent,
      remainingPercent,
      sampledAtMs,
      resetAtMs,
      isLatestForWindow: false,
      isBreached: false
    })
  }

  // Mark the most recently sampled non-default account (or default if alone) per provider+window
  const latestByGroup = new Map<string, UsageEntry>()
  for (const entry of parsed) {
    const groupKey = `${entry.provider}|${entry.windowName}`
    const current = latestByGroup.get(groupKey)
    if (!current) {
      latestByGroup.set(groupKey, entry)
      continue
    }
    const entryIsSpecific = entry.account !== 'default'
    const currentIsSpecific = current.account !== 'default'
    if (entryIsSpecific && !currentIsSpecific) {
      latestByGroup.set(groupKey, entry)
    } else if (entryIsSpecific === currentIsSpecific && entry.sampledAtMs > current.sampledAtMs) {
      latestByGroup.set(groupKey, entry)
    }
  }
  for (const winner of latestByGroup.values()) {
    winner.isLatestForWindow = true
  }

  // Evaluate threshold against latest entries for included windows and watched provider
  const breachedKeys: string[] = []
  let lowestRemainingPercent: number | null = null

  for (const entry of parsed) {
    const watched =
      entry.isLatestForWindow &&
      isWindowIncluded(entry.windowName, entry.windowMinutes, settings) &&
      isProviderWatched(entry.provider, settings)
    const applicable = watched && limits(entry, settings)
    if (applicable) {
      entry.limits = applicable
      if (lowestRemainingPercent === null || entry.remainingPercent < lowestRemainingPercent) {
        lowestRemainingPercent = entry.remainingPercent
      }
      if (entry.remainingPercent <= entry.limits.high) {
        entry.isBreached = true
        breachedKeys.push(entry.key)
      }
    }
  }

  parsed.sort((a, b) => {
    if (a.isLatestForWindow !== b.isLatestForWindow) return a.isLatestForWindow ? -1 : 1
    if (a.isBreached !== b.isBreached) return a.isBreached ? -1 : 1
    return b.sampledAtMs - a.sampledAtMs
  })

  const status: QuotaSnapshot['status'] = !enabled
    ? 'paused'
    : breachedKeys.length > 0
      ? 'triggered'
      : 'ok'

  return {
    enabled,
    status,
    ...settings,
    lowestRemainingPercent,
    breachedKeys,
    entries: parsed,
    readingsPath,
    checkedAtMs: nowMs
  }
}

export function decideGuard(snapshot: QuotaSnapshot, targetAgent?: string | null, model?: string) {
  if (!snapshot.enabled || snapshot.actionMode !== 'block') return
  const candidates = snapshot.entries.filter(entry => entry.isLatestForWindow &&
    isWindowIncluded(entry.windowName, entry.windowMinutes, snapshot) &&
    isProviderWatched(entry.provider, snapshot, targetAgent ?? undefined))
  const warning = candidates.find(e => e.isBreached)
  if (!warning?.limits) return
  const uncertain = { entry: warning, threshold: warning.limits.high, deny: false }
  if (!targetAgent) return uncertain
  if (warning.provider !== 'antigravity') {
    return { entry: warning, threshold: warning.limits.high, deny: true }
  }

  const kind = model && family(model)
  if (model && kind) {
    const threshold = limit(snapshot, model)
    if (threshold === undefined) return
    const entry = candidates.find(e => pool(e) === (kind === 'gemini' ? 'gemini' : '3p') &&
      e.remainingPercent <= threshold)
    return entry && { entry, threshold, deny: true }
  }

  // No model on prompt events. A missing pool or mismatched accounts cannot prove a full block.
  const reached = candidates.filter(e => pool(e) && e.limits?.complete && e.remainingPercent <= e.limits.low)
  const entry = reached.find(e => pool(e) === 'gemini' &&
    reached.some(other => pool(other) === '3p' && other.account === e.account))
  if (!entry?.limits || candidates.some(e => !pool(e))) return uncertain
  return { entry, threshold: entry.limits.low, deny: true }
}

export function formatShortAccount(account: string): string {
  if (account === 'default') return 'default'
  if (account.length <= 10) return account
  return account.slice(0, 8)
}

export function buildDenyReason(entry: UsageEntry, threshold: number, t = messages('en')): string {
  const { group, period } = quotaLabel(entry, t)
  const account = entry.account === 'default' ? t.defaultAccount : formatShortAccount(entry.account)
  return `${group} (${account} · ${period}) · ${t.remaining} ${entry.remainingPercent}% · ${t.threshold} ${threshold}%`
}
