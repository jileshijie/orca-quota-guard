import { localeKey, messages, type Messages } from './i18n'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import type { ActionMode, GuardSettings, ProviderFilter, QuotaSnapshot } from './protocol'
import {
  buildDenyReason,
  DEFAULT_SETTINGS,
  findBlockingEntry,
  parseReadings,
  type RawReadingsFile
} from './quota'

const STORAGE_ENABLED = 'enabled'
const STORAGE_NOTIFIED = 'notifiedKeys'
const STATUS_BAR_ID = 'quota-guard-status'

function defaultReadingsPath(): string {
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'orca', 'orca-usage-readings.json')
  }
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming')
    return join(appData, 'orca', 'orca-usage-readings.json')
  }
  const xdg = process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config')
  return join(xdg, 'orca', 'orca-usage-readings.json')
}

async function readSettings(orca: OrcaWorkerApi): Promise<GuardSettings> {
  const all = await orca.settings.get()
  const minRaw = all.minRemainingPercent
  const minRemainingPercent =
    typeof minRaw === 'number' && Number.isFinite(minRaw)
      ? Math.max(1, Math.min(50, Math.round(minRaw)))
      : DEFAULT_SETTINGS.minRemainingPercent

  const providerRaw = String(all.providerFilter ?? DEFAULT_SETTINGS.providerFilter)
  const providerFilter: ProviderFilter =
    providerRaw === 'antigravity' ||
    providerRaw === 'codex' ||
    providerRaw === 'claude' ||
    providerRaw === 'copilot'
      ? providerRaw
      : 'all'

  const actionRaw = String(all.actionMode ?? DEFAULT_SETTINGS.actionMode)
  const actionMode: ActionMode = actionRaw === 'notify' ? 'notify' : 'block'

  const pollRaw = all.pollIntervalSeconds
  const pollIntervalSeconds =
    typeof pollRaw === 'number' && Number.isFinite(pollRaw)
      ? Math.max(15, Math.min(600, Math.round(pollRaw)))
      : DEFAULT_SETTINGS.pollIntervalSeconds

  return {
    minRemainingPercent,
    providerFilter,
    actionMode,
    includeSession: typeof all.includeSession === 'boolean' ? all.includeSession : DEFAULT_SETTINGS.includeSession,
    includeWeekly: typeof all.includeWeekly === 'boolean' ? all.includeWeekly : DEFAULT_SETTINGS.includeWeekly,
    pollIntervalSeconds
  }
}

async function isEnabled(orca: OrcaWorkerApi): Promise<boolean> {
  const stored = await orca.storage.get(STORAGE_ENABLED)
  return typeof stored === 'boolean' ? stored : true
}

async function getNotifiedKeys(orca: OrcaWorkerApi): Promise<Set<string>> {
  const stored = await orca.storage.get(STORAGE_NOTIFIED)
  if (!Array.isArray(stored)) return new Set()
  return new Set(stored.filter((item): item is string => typeof item === 'string'))
}

async function notifySafe(orca: OrcaWorkerApi, title: string, body: string): Promise<void> {
  try {
    await orca.host.call('notifications.show', { title, body })
  } catch (err) {
    orca.log(`notifications.show failed: ${err instanceof Error ? err.message : String(err)}`)
  }
}

async function updateStatusBar(orca: OrcaWorkerApi, snapshot: QuotaSnapshot, t: Messages): Promise<void> {
  try {
    if (!orca.host.has('statusBar.update')) return
    let text = t.quota + " --"
    let tone: 'neutral' | 'success' | 'warning' | 'danger' = 'neutral'
    let tooltip = `Quota Guard · ${t.threshold} ${snapshot.minRemainingPercent}%`

    if (!snapshot.enabled) {
      text = t.quota + ' · ' + t.paused
      tone = 'neutral'
      tooltip = t.paused + ' · ' + t.refresh
    } else if (snapshot.status === 'error') {
      text = t.quota + ' !'
      tone = 'warning'
      tooltip = `Quota Guard · ${t.failed} · ${snapshot.error ?? ''}`
    } else if (snapshot.status === 'triggered' && snapshot.lowestRemainingPercent !== null) {
      text = `${t.quota} ${snapshot.lowestRemainingPercent}%!`
      tone = 'danger'
      tooltip = `${t.triggered} (${snapshot.breachedKeys.length}) · ${t.threshold} ${snapshot.minRemainingPercent}%`
    } else if (snapshot.lowestRemainingPercent !== null) {
      text = `${t.quota} ${snapshot.lowestRemainingPercent}%`
      tone = snapshot.lowestRemainingPercent <= snapshot.minRemainingPercent + 10 ? 'warning' : 'success'
      tooltip = `${t.ok} · ${t.lowest} ${snapshot.lowestRemainingPercent}% · ${t.threshold} ${snapshot.minRemainingPercent}%`
    }

    await orca.host.call('statusBar.update', {
      id: STATUS_BAR_ID,
      text,
      icon: 'gauge',
      tone,
      tooltip
    })
  } catch (err) {
    orca.log(`statusBar.update failed: ${err instanceof Error ? err.message : String(err)}`)
  }
}

export default function activate(orca: OrcaWorkerApi): void {
  const readingsPath = defaultReadingsPath()
  let t = messages('en')
  async function loadLocale() {
    t = messages(await orca.storage.get(localeKey).catch(() => null))
  }
  let cachedSettings: GuardSettings = { ...DEFAULT_SETTINGS }
  let cachedSnapshot: QuotaSnapshot = {
    enabled: true,
    status: 'ok',
    minRemainingPercent: DEFAULT_SETTINGS.minRemainingPercent,
    providerFilter: DEFAULT_SETTINGS.providerFilter,
    actionMode: DEFAULT_SETTINGS.actionMode,
    includeSession: DEFAULT_SETTINGS.includeSession,
    includeWeekly: DEFAULT_SETTINGS.includeWeekly,
    pollIntervalSeconds: DEFAULT_SETTINGS.pollIntervalSeconds,
    lowestRemainingPercent: null,
    breachedKeys: [],
    entries: [],
    readingsPath,
    checkedAtMs: Date.now()
  }
  let timer: ReturnType<typeof setInterval> | null = null

  async function refresh(options?: { announce?: boolean }): Promise<QuotaSnapshot> {
    const [settings, enabled] = await Promise.all([readSettings(orca), isEnabled(orca), loadLocale()])
    cachedSettings = settings

    let next: QuotaSnapshot
    try {
      const content = await readFile(readingsPath, 'utf8')
      const raw = JSON.parse(content) as RawReadingsFile
      next = parseReadings(raw, settings, readingsPath, enabled, Date.now())
    } catch (err) {
      next = {
        enabled,
        status: enabled ? 'error' : 'paused',
        minRemainingPercent: settings.minRemainingPercent,
        providerFilter: settings.providerFilter,
        actionMode: settings.actionMode,
        includeSession: settings.includeSession,
        includeWeekly: settings.includeWeekly,
        pollIntervalSeconds: settings.pollIntervalSeconds,
        lowestRemainingPercent: null,
        breachedKeys: [],
        entries: [],
        readingsPath,
        checkedAtMs: Date.now(),
        error: err instanceof Error ? err.message : String(err)
      }
    }

    cachedSnapshot = next
    await updateStatusBar(orca, next, t)
    orca.panels.post('quota.updated', next)

    if (enabled && next.breachedKeys.length > 0) {
      const notified = await getNotifiedKeys(orca)
      const fresh = next.entries.filter((entry) => entry.isBreached && !notified.has(`${entry.key}:${entry.usedPercent >= 100 ? '100' : 'low'}`))
      if (fresh.length > 0 || options?.announce) {
        const first = fresh[0] ?? next.entries.find((entry) => entry.isBreached)
        if (first) {
          const modeLabel = t[settings.actionMode]
          await notifySafe(
            orca,
            'Quota Guard · ' + t.alert,
            `${buildDenyReason(first, settings.minRemainingPercent, t)} · ${modeLabel}`
          )
        }
        for (const item of fresh) {
          notified.add(`${item.key}:${item.usedPercent >= 100 ? '100' : 'low'}`)
        }
        await orca.storage.set(STORAGE_NOTIFIED, Array.from(notified).slice(-100))
      }
    } else if (enabled && next.breachedKeys.length === 0) {
      // Clear previously notified keys once recovered above threshold
      const notified = await getNotifiedKeys(orca)
      if (notified.size > 0) {
        await orca.storage.set(STORAGE_NOTIFIED, [])
      }
    }

    return next
  }

  function schedulePolling(intervalSeconds: number): void {
    if (timer) clearInterval(timer)
    timer = setInterval(() => {
      void refresh()
    }, intervalSeconds * 1000)
    if (typeof timer.unref === 'function') timer.unref()
  }

  // Decide synchronously from cached snapshot so hooks stay well under Orca's 2 s timeout.
  orca.hooks.on('agent.launch.before', (event, next) => {
    const blocking = findBlockingEntry(cachedSnapshot, cachedSettings, event.agent)
    if (blocking) {
      const reason = buildDenyReason(blocking, cachedSettings.minRemainingPercent, t)
      orca.log(`Blocked agent.launch.before (${event.agent}): ${reason}`)
      void notifySafe(orca, 'Quota Guard · ' + t.launch, reason)
      return { deny: reason }
    }
    return next(event)
  })

  orca.hooks.on('agent.prompt.before', (event, next) => {
    const blocking = findBlockingEntry(cachedSnapshot, cachedSettings, event.agent)
    if (blocking) {
      const reason = buildDenyReason(blocking, cachedSettings.minRemainingPercent, t)
      orca.log(`Blocked agent.prompt.before (${event.agent ?? 'unknown'}): ${reason}`)
      void notifySafe(orca, 'Quota Guard · ' + t.prompt, reason)
      return { deny: reason }
    }
    return next(event)
  })

  orca.panels.handle('quota.getState', async () => cachedSnapshot)
  orca.panels.handle('quota.refresh', async () => refresh({ announce: false }))
  orca.panels.handle('quota.setEnabled', async ({ enabled }) => {
    await orca.storage.set(STORAGE_ENABLED, enabled)
    return refresh({ announce: false })
  })
  orca.panels.handle('quota.setThreshold', async ({ minRemainingPercent }) => {
    const clamped = Math.max(1, Math.min(50, Math.round(minRemainingPercent)))
    await orca.settings.set('minRemainingPercent', clamped)
    return refresh({ announce: false })
  })
  orca.panels.handle('quota.resetAlerts', async () => {
    await orca.storage.set(STORAGE_NOTIFIED, [])
    return { ok: true }
  })

  orca.commands.register('quota-guard.refresh', async () => {
    const snapshot = await refresh({ announce: false })
    if (snapshot.error) return `Quota Guard · ${t.failed} · ${snapshot.error}`
    return `Quota Guard · ${t[snapshot.status]} · ${t.lowest} ${snapshot.lowestRemainingPercent ?? '--'}% · ${t.threshold} ${snapshot.minRemainingPercent}%`
  })

  orca.commands.register('quota-guard.toggle', async () => {
    const current = await isEnabled(orca)
    await orca.storage.set(STORAGE_ENABLED, !current)
    const snapshot = await refresh({ announce: false })
    return `Quota Guard · ${t[snapshot.status]}`
  })

  orca.storage.onDidChange(({ key }) => {
    if (key === localeKey) void loadLocale().then(() => updateStatusBar(orca, cachedSnapshot, t))
  })

  orca.settings.onDidChange(() => {
    void refresh({ announce: false }).then(() => {
      schedulePolling(cachedSettings.pollIntervalSeconds)
    })
  })

  void refresh({ announce: false }).then(() => {
    schedulePolling(cachedSettings.pollIntervalSeconds)
  })
}
