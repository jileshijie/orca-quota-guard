import type { UsageEntry } from './protocol'

export const localeKey = 'uiLocale'

export function language(locale: unknown) {
  const code = typeof locale === 'string' ? locale.toLowerCase().replace(/_/g, '-') : ''
  if (/^zh(-(hans|cn|sg)(-|$)|$)/.test(code)) return 'zh-CN'
  if (/^de(-|$)/.test(code)) return 'de'
  if (/^ja(-|$)/.test(code)) return 'ja'
  return 'en'
}

const en = {
  paused: 'Paused',
  error: 'Read error',
  triggered: 'Guard triggered',
  ok: 'Monitoring',
  hours: '5 hours',
  weekly: 'Weekly',
  session: 'Session',
  account: 'Account',
  defaultAccount: 'Default',
  empty: 'Exhausted',
  remaining: 'Left',
  used: 'Used',
  reset: 'Resets',
  loading: 'Loading quota',
  guard: 'Quota protection',
  enable: 'Enable protection',
  threshold: 'Remaining threshold',
  block: 'Block and notify',
  notify: 'Notify only',
  all: 'All providers',
  refresh: 'Refresh',
  failed: 'Cannot read quota',
  noData: 'No readings yet',
  waiting: 'Waiting for Orca to update',
  current: 'Lowest balances first',
  history: 'Other accounts · no blocking',
  checked: 'Last checked',
  settings: 'More settings',
  provider: 'Provider',
  action: 'Action',
  shortWindow: 'Session / 5 hours',
  poll: 'Refresh interval (seconds)',
  quota: 'Quota',
  alert: 'Low quota',
  launch: 'Agent launch blocked',
  prompt: 'Automated prompt blocked',
  lowest: 'Lowest balance',
  saveError: 'Could not save settings'
}

const zh: typeof en = {
  paused: '已暂停',
  error: '读取异常',
  triggered: '已触发保护',
  ok: '监控中',
  hours: '5 小时',
  weekly: '每周',
  session: '会话',
  account: '账号',
  defaultAccount: '默认',
  empty: '已耗尽',
  remaining: '剩余',
  used: '已用',
  reset: '重置时间',
  loading: '正在加载额度',
  guard: '额度保护',
  enable: '启用额度保护',
  threshold: '剩余额度阈值',
  block: '拦截并通知',
  notify: '仅通知',
  all: '全部提供商',
  refresh: '刷新',
  failed: '无法读取额度数据',
  noData: '暂无用量读数',
  waiting: '等待 Orca 写入',
  current: '当前额度（剩余最少的优先）',
  history: '其他账号/历史记录（不触发拦截）',
  checked: '上次检查',
  settings: '更多设置',
  provider: '监控范围',
  action: '触发动作',
  shortWindow: '会话 / 5 小时',
  poll: '刷新间隔（秒）',
  quota: '额度',
  alert: '额度告警',
  launch: '已阻止启动 Agent',
  prompt: '已阻止自动提交提示词',
  lowest: '最低剩余额度',
  saveError: '设置保存失败'
}

const ja: typeof en = {
  paused: '一時停止中',
  error: '読み込みエラー',
  triggered: '保護作動中',
  ok: '監視中',
  hours: '5時間',
  weekly: '週間',
  session: 'セッション',
  account: 'アカウント',
  defaultAccount: '既定',
  empty: '残量なし',
  remaining: '残り',
  used: '使用済み',
  reset: 'リセット',
  loading: '残量を読み込み中',
  guard: '利用枠の保護',
  enable: '保護を有効にする',
  threshold: '残量のしきい値',
  block: 'ブロックして通知',
  notify: '通知のみ',
  all: '全プロバイダー',
  refresh: '更新',
  failed: '残量を読み込めません',
  noData: '利用データなし',
  waiting: 'Orca の更新待ち',
  current: '残量の少ない順',
  history: '他のアカウント・履歴（保護対象外）',
  checked: '最終確認',
  settings: 'その他の設定',
  provider: '監視対象',
  action: '動作',
  shortWindow: 'セッション / 5時間',
  poll: '更新間隔（秒）',
  quota: '残量',
  alert: '残量警告',
  launch: 'エージェントの起動をブロック',
  prompt: '自動送信をブロック',
  lowest: '最小残量',
  saveError: '設定を保存できません'
}

const de: typeof en = {
  paused: 'Pausiert',
  error: 'Lesefehler',
  triggered: 'Schutz ausgelöst',
  ok: 'Aktiv',
  hours: '5 Stunden',
  weekly: 'Wöchentlich',
  session: 'Sitzung',
  account: 'Konto',
  defaultAccount: 'Standard',
  empty: 'Aufgebraucht',
  remaining: 'Übrig',
  used: 'Verbraucht',
  reset: 'Zurücksetzung',
  loading: 'Kontingent wird geladen',
  guard: 'Kontingentschutz',
  enable: 'Schutz aktivieren',
  threshold: 'Restschwelle',
  block: 'Sperren und melden',
  notify: 'Nur melden',
  all: 'Alle Anbieter',
  refresh: 'Aktualisieren',
  failed: 'Kontingent nicht lesbar',
  noData: 'Noch keine Messwerte',
  waiting: 'Warte auf Orca',
  current: 'Geringste Restmenge zuerst',
  history: 'Andere Konten · keine Sperre',
  checked: 'Letzte Prüfung',
  settings: 'Weitere Einstellungen',
  provider: 'Anbieter',
  action: 'Aktion',
  shortWindow: 'Sitzung / 5 Stunden',
  poll: 'Intervall (Sekunden)',
  quota: 'Kontingent',
  alert: 'Kontingent knapp',
  launch: 'Agentenstart blockiert',
  prompt: 'Automatische Anfrage blockiert',
  lowest: 'Niedrigster Restwert',
  saveError: 'Speichern fehlgeschlagen'
}

const translations = { en, 'zh-CN': zh, ja, de }
export type Messages = typeof en
export function messages(locale: unknown): Messages {
  return translations[language(locale)]
}

export function quotaLabel(entry: UsageEntry, t: Messages) {
  const match = entry.provider === 'antigravity' && /^(gemini|3p)-(5h|weekly)$/.exec(entry.windowName)
  if (match) return {
    group: 'Antigravity · ' + (match[1] === 'gemini' ? 'Gemini' : 'Claude / GPT'),
    period: match[2] === '5h' ? t.hours : t.weekly
  }
  const name = entry.windowName
  const period = name === 'session' ? t.session : name === 'weekly' ? t.weekly : name === '5h' ? t.hours : name
  return { group: entry.provider, period }
}
