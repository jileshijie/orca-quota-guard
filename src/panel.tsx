import {
  atom,
  Badge,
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
  if (account === 'default') return 'default'
  return account.length > 10 ? account.slice(0, 8) : account
}

function statusBadge(snapshot: QuotaSnapshot): { label: string; tone: 'success' | 'danger' | 'neutral' | 'warning' } {
  if (!snapshot.enabled || snapshot.status === 'paused') return { label: '已暂停', tone: 'neutral' }
  if (snapshot.status === 'error') return { label: '读取异常', tone: 'warning' }
  if (snapshot.status === 'triggered') return { label: '已触发保护', tone: 'danger' }
  return { label: '监控中', tone: 'success' }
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
  const match = entry.provider === 'antigravity' && /^(gemini|3p)-(5h|weekly)$/.exec(entry.windowName)
  if (!match) return { group: entry.provider, period: entry.windowName }
  return {
    group: 'Antigravity · ' + (match[1] === 'gemini' ? 'Gemini' : 'Claude / GPT'),
    period: match[2] === '5h' ? '5 小时' : '每周'
  }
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

function QuotaCards({ entries, threshold }: { entries: UsageEntry[]; threshold: number }) {
  return (
    <>
      {groupEntries(entries).map((entries) => (
        <Card key={entries[0].key} title={quotaLabel(entries[0]).group}>
          <Stack gap="sm">
            <Text muted size="xs">账号 {shortAccount(entries[0].account)}</Text>
            {entries.map((entry) => (
              <EntryRow key={entry.key} entry={entry} threshold={threshold} />
            ))}
          </Stack>
        </Card>
      ))}
    </>
  )
}

function EntryRow({ entry, threshold }: { entry: UsageEntry; threshold: number }) {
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
        <Badge tone={tone}>{entry.remainingPercent === 0 ? '已耗尽 · ' : ''}剩余 {entry.remainingPercent}%</Badge>
      </Row>
      <Progress label={`${quotaLabel(entry).group} ${quotaLabel(entry).period} 已用`} labelHidden value={entry.usedPercent} />
      {entry.resetAtMs !== null && (
        <Text muted size="xs">重置时间 {new Date(entry.resetAtMs).toLocaleString('zh-CN')}</Text>
      )}
      <Row justify="between" align="center">
        <Text muted size="xs">
          已用 {entry.usedPercent}%
        </Text>
        <Text muted size="xs">
          <RelativeTime at={entry.sampledAtMs} />
        </Text>
      </Row>
    </Stack>
  )
}

export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(plugin.on('quota.updated', (next) => set(snapshotAtom, next)))
  void plugin.request('quota.getState').then((next) => set(snapshotAtom, next))
}

export default function Panel() {
  const snapshot = read(snapshotAtom)
  const busy = read(busyAtom)

  if (!snapshot) {
    return (
      <Stack gap="md" align="center">
        <Spinner label="正在加载额度监控状态" />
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

      <Card title="保护开关">
        <Stack gap="sm">
          <Switch
            label={snapshot.enabled ? '启用额度保护' : '额度保护已暂停'}
            checked={snapshot.enabled}
            disabled={busy}
            onChange={(checked) => void toggleEnabled(checked)}
          />
          <Slider
            label={`剩余额度阈值：${snapshot.minRemainingPercent}%（已用 ≥ ${100 - snapshot.minRemainingPercent}%）`}
            value={snapshot.minRemainingPercent}
            min={1}
            max={50}
            step={1}
            showValue
            onChange={(value) => void updateThreshold(value)}
          />
          <Row justify="between" align="center">
            <Text muted size="xs">
              动作：{snapshot.actionMode === 'block' ? '拦截自动启动/Prompt + 通知' : '仅通知'} · 范围：{snapshot.providerFilter}
            </Text>
            <Button size="xs" variant="outline" icon="refresh" disabled={busy} onPress={() => void refresh()}>
              刷新
            </Button>
          </Row>
        </Stack>
      </Card>

      {snapshot.error ? (
        <EmptyState title="无法读取额度数据" description={snapshot.error} icon="warning" />
      ) : latestEntries.length === 0 ? (
        <EmptyState title="暂无用量读数" description="等待 Orca 写入 orca-usage-readings.json。" icon="gauge" />
      ) : (
        <Stack gap="xs">
          <Text weight="semibold" size="xs" muted>
            当前额度（剩余最少的优先）
          </Text>
          <QuotaCards entries={latestEntries} threshold={snapshot.minRemainingPercent} />
        </Stack>
      )}

      {otherEntries.length > 0 && (
        <>
          <Separator />
          <Stack gap="xs">
            <Text weight="semibold" size="xs" muted>
              其他账号/历史记录（不触发拦截）
            </Text>
            <QuotaCards entries={otherEntries.slice(0, 6)} threshold={snapshot.minRemainingPercent} />
          </Stack>
        </>
      )}

      <Text muted size="xs">
        上次检查：<RelativeTime at={snapshot.checkedAtMs} />
      </Text>
    </Stack>
  )
}
