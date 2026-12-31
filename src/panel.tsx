import { family, limits, rulesKey, targets } from './modelRules'
import { language, localeKey, messages, quotaLabel as describeQuota } from './i18n'
import {
  atom, env, settings, storage, Collapsible, Select,
  Badge,
  Input,
  Button,
  Card,
  EmptyState,
  Heading,
  plugin,
  Progress,
  read,
  RelativeTime,
  Row,
  Separator,
  set,
  Slider,
  Spinner,
  Stack,
  Switch,
  Text,
  type PanelContext
} from 'orca'
import type { QuotaSnapshot, UsageEntry } from './protocol'

const snapshotAtom = atom<QuotaSnapshot | null>(null)
const busyAtom = atom(false)

function shortAccount(account: string): string {
  if (account === 'default') return messages(env.locale).defaultAccount
  return account.length > 10 ? account.slice(0, 8) : account
}

function statusBadge(snapshot: QuotaSnapshot): { label: string; tone: 'success' | 'danger' | 'neutral' | 'warning' } {
  const t = messages(env.locale)
  if (!snapshot.enabled || snapshot.status === 'paused') return { label: t.paused, tone: 'neutral' }
  if (snapshot.status === 'error') return { label: t.error, tone: 'warning' }
  if (snapshot.status === 'triggered') return { label: t.triggered, tone: 'danger' }
  return { label: t.ok, tone: 'success' }
}

async function refresh(): Promise<void> {
  set(busyAtom, true)
  try {
    const next = await plugin.request('quota.refresh')
    set(snapshotAtom, next)
  } finally {
    set(busyAtom, false)
  }
}

async function toggleEnabled(enabled: boolean): Promise<void> {
  set(busyAtom, true)
  try {
    const next = await plugin.request('quota.setEnabled', { enabled })
    set(snapshotAtom, next)
  } finally {
    set(busyAtom, false)
  }
}

async function updateThreshold(value: number): Promise<void> {
  const next = await plugin.request('quota.setThreshold', { minRemainingPercent: value })
  set(snapshotAtom, next)
}

function quotaLabel(entry: UsageEntry) {
  return describeQuota(entry, messages(env.locale))
}

const saveFailed = atom(false)

async function save(key: string, value: boolean | string | number) {
  try {
    await settings.set(key, value)
    set(saveFailed, false)
  } catch {
    set(saveFailed, true)
  }
}

const selectedTarget = atom('gemini')
const customId = atom('')
const draftLimit = atom<number | null>(null)
const savingRule = atom(false)

function ModelRules({ snapshot }: { snapshot: QuotaSnapshot }) {
  const t = messages(env.locale)
  const selected = read(selectedTarget)
  const id = selected === 'exact' ? read(customId).trim().toLowerCase() : selected
  const valid = selected !== 'exact' || (!!family(id) && id.includes('-'))
  const rules = snapshot.modelThresholds
  const percent = read(draftLimit) ?? (valid ? rules[id] ?? rules[family(id) ?? ''] : undefined) ?? snapshot.minRemainingPercent
  const busy = read(savingRule)
  async function change(key: string, value?: number) {
    set(savingRule, true)
    try {
      const updated = { ...rules }
      if (value === undefined) delete updated[key]
      else updated[key] = value
      await storage.set(rulesKey, updated)
      await refresh()
      set(draftLimit, null)
      set(saveFailed, false)
    } catch {
      set(saveFailed, true)
    } finally {
      set(savingRule, false)
    }
  }
  return (
    <Collapsible title={t.rules}>
      <Stack gap="sm">
        <Text muted size="xs">{t.ruleHint}</Text>
        {Object.entries(rules).map(([key, value]) => (
          <Row key={key} justify="between">
            <Text size="xs">{targets[key as keyof typeof targets] ?? key} · {value}%</Text>
            <Button size="xs" variant="outline" disabled={busy}
              onPress={() => void change(key)}>{t.resetRule}</Button>
          </Row>
        ))}
        <Select label={t.rules} value={selected} disabled={busy}
          options={[...Object.entries(targets).map(([value, label]) => ({ value, label })),
            { value: 'exact', label: t.exact }]}
          onChange={value => { set(selectedTarget, value); set(draftLimit, null) }} />
        {selected === 'exact' && <Input label={t.modelId} placeholder="gemini-4-neon-high" maxLength={100}
          disabled={busy} value={read(customId)} invalid={!!id && !valid}
          onChange={value => { set(customId, value); set(draftLimit, null) }} />}
        <Slider label={t.threshold} min={1} max={50} step={1} showValue value={percent}
          disabled={busy} onChange={value => set(draftLimit, value)} />
        <Button disabled={busy || !valid} onPress={() => void change(id, percent)}>{t.save}</Button>
        {read(saveFailed) && <Text>{t.saveError}</Text>}
      </Stack>
    </Collapsible>
  )
}

function Options({ snapshot }: { snapshot: QuotaSnapshot }) {
  const t = messages(env.locale)
  return (
    <Collapsible title={t.settings}>
      <Stack gap="sm">
        <Select label={t.provider} value={snapshot.providerFilter}
          options={['all', 'antigravity', 'codex', 'claude', 'copilot'].map(value => ({
            value, label: value === 'all' ? t.all : value
          }))} onChange={value => void save('providerFilter', value)} />
        <Select label={t.action} value={snapshot.actionMode}
          options={[{ value: 'block', label: t.block }, { value: 'notify', label: t.notify }]}
          onChange={value => void save('actionMode', value)} />
        <Switch label={t.shortWindow} checked={snapshot.includeSession}
          onChange={value => void save('includeSession', value)} />
        <Switch label={t.weekly} checked={snapshot.includeWeekly}
          onChange={value => void save('includeWeekly', value)} />
        <Slider label={t.poll} min={15} max={600} step={1} showValue value={snapshot.pollIntervalSeconds}
          onChange={value => void save('pollIntervalSeconds', value)} />
        {read(saveFailed) && <Text>{t.saveError}</Text>}
      </Stack>
    </Collapsible>
  )
}

function groupEntries(entries: UsageEntry[]) {
  const groups = new Map<string, UsageEntry[]>()
  for (const entry of [...entries].sort((a, b) => a.remainingPercent - b.remainingPercent)) {
    const key = JSON.stringify([quotaLabel(entry).group, entry.account])
    const group = groups.get(key)
    if (group) group.push(entry)
    else groups.set(key, [entry])
  }
  return [...groups.values()]
}

function RuleSummary({ entry, snapshot }: { entry: UsageEntry; snapshot: QuotaSnapshot }) {
  const t = messages(env.locale)
  const { low, high } = limits(entry, snapshot)
  if (low === high && high === snapshot.minRemainingPercent) return null
  return <Text muted size="xs">{t.threshold} {low === high ? high : `${low}–${high}`}%</Text>
}

function QuotaCards({ entries, snapshot }: { entries: UsageEntry[]; snapshot: QuotaSnapshot }) {
  const t = messages(env.locale)
  return (
    <>
      {groupEntries(entries).map((entries) => (
        <Card key={entries[0].key} title={quotaLabel(entries[0]).group}>
          <Stack gap="sm">
            <Text muted size="xs">{t.account} {shortAccount(entries[0].account)}</Text>
            <RuleSummary entry={entries[0]} snapshot={snapshot} />
            {entries.map((entry) => (
              <EntryRow key={entry.key} entry={entry} threshold={limits(entry, snapshot).high} />
            ))}
          </Stack>
        </Card>
      ))}
    </>
  )
}

function EntryRow({ entry, threshold }: { entry: UsageEntry; threshold: number }) {
  const t = messages(env.locale)
  const tone: 'danger' | 'warning' | 'neutral' = entry.remainingPercent === 0 || entry.isBreached
    ? 'danger'
    : entry.remainingPercent <= threshold + 10
      ? 'warning'
      : 'neutral'

  return (
    <Stack gap="xs">
      <Row justify="between" align="center">
        <Text weight="medium" size="sm">
          {quotaLabel(entry).period}
        </Text>
        <Badge tone={tone}>{entry.remainingPercent === 0 ? t.empty + ' · ' : ''}{t.remaining} {entry.remainingPercent}%</Badge>
      </Row>
      <Progress label={`${quotaLabel(entry).group} ${quotaLabel(entry).period} ${t.used}`} labelHidden value={entry.usedPercent} />
      {entry.resetAtMs !== null && (
        <Text muted size="xs">{t.reset} {new Date(entry.resetAtMs).toLocaleString(language(env.locale))}</Text>
      )}
      <Row justify="between" align="center">
        <Text muted size="xs">
          {t.used} {entry.usedPercent}%
        </Text>
        <Text muted size="xs">
          <RelativeTime at={entry.sampledAtMs} />
        </Text>
      </Row>
    </Stack>
  )
}

export function setup(ctx: PanelContext): void {
  let synced = ''
  function syncLocale() {
    const locale = language(env.locale)
    if (locale === synced) return
    synced = locale
    void storage.set(localeKey, locale).catch(() => { synced = '' })
  }
  syncLocale()
  ctx.subscriptions.push(plugin.on('quota.updated', (next) => {
    syncLocale()
    set(snapshotAtom, next)
  }))
  void plugin.request('quota.getState').then((next) => set(snapshotAtom, next))
}

export default function Panel() {
  const t = messages(env.locale)
  const snapshot = read(snapshotAtom)
  const busy = read(busyAtom)

  if (!snapshot) {
    return (
      <Stack gap="md" align="center">
        <Spinner label={t.loading} />
      </Stack>
    )
  }

  const badge = statusBadge(snapshot)
  const latestEntries = snapshot.entries.filter((entry) => entry.isLatestForWindow)
  const otherEntries = snapshot.entries.filter((entry) => !entry.isLatestForWindow)

  return (
    <Stack gap="md">
      <Row justify="between" align="center">
        <Heading level={2}>Quota Guard</Heading>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </Row>

      <Card title={t.guard}>
        <Stack gap="sm">
          <Switch
            label={snapshot.enabled ? t.enable : t.paused}
            checked={snapshot.enabled}
            disabled={busy}
            onChange={(checked) => void toggleEnabled(checked)}
          />
          <Slider
            label={`${t.global} · ${t.threshold} ${snapshot.minRemainingPercent}% (${t.used} ≥ ${100 - snapshot.minRemainingPercent}%)`}
            value={snapshot.minRemainingPercent}
            min={1}
            max={50}
            step={1}
            showValue
            onChange={(value) => void updateThreshold(value)}
          />
          <Row justify="between" align="center">
            <Text muted size="xs">
              {t[snapshot.actionMode]} · {snapshot.providerFilter === 'all' ? t.all : snapshot.providerFilter}
            </Text>
            <Button size="xs" variant="outline" icon="refresh" disabled={busy} onPress={() => void refresh()}>
              {t.refresh}
            </Button>
          </Row>
          <ModelRules snapshot={snapshot} />
          <Options snapshot={snapshot} />
        </Stack>
      </Card>

      {snapshot.error ? (
        <EmptyState title={t.failed} description={snapshot.error} icon="warning" />
      ) : latestEntries.length === 0 ? (
        <EmptyState title={t.noData} description={t.waiting + " · orca-usage-readings.json"} icon="gauge" />
      ) : (
        <Stack gap="xs">
          <Text weight="semibold" size="xs" muted>
            {t.current}
          </Text>
          <QuotaCards entries={latestEntries} snapshot={snapshot} />
        </Stack>
      )}

      {otherEntries.length > 0 && (
        <>
          <Separator />
          <Stack gap="xs">
            <Text weight="semibold" size="xs" muted>
              {t.history}
            </Text>
            <QuotaCards entries={otherEntries.slice(0, 6)} snapshot={snapshot} />
          </Stack>
        </>
      )}

      <Text muted size="xs">
        {t.checked} <RelativeTime at={snapshot.checkedAtMs} />
      </Text>
    </Stack>
  )
}
