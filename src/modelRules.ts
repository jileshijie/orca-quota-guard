import type { GuardSettings, UsageEntry } from './protocol'

export const rulesKey = 'modelThresholds'
export const targets = {
  gemini: 'Antigravity · Gemini',
  claude: 'Antigravity · Claude',
  gpt: 'Antigravity · GPT',
  codex: 'Codex',
  anthropic: 'Claude Code',
  copilot: 'Copilot'
}

export function family(id: string) {
  return /^(gemini|claude|gpt)(?:-[a-z0-9][a-z0-9.:-]*)?$/.exec(id)?.[1]
}

export function readRules(raw: unknown): Record<string, number> {
  const rules: Record<string, number> = {}
  if (!raw || typeof raw !== 'object') return rules
  for (const [id, value] of Object.entries(raw)) {
    if (id.length <= 100 && (Object.hasOwn(targets, id) || family(id)) &&
        typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 50) {
      rules[id] = value
    }
  }
  return rules
}

// Only accept simple agy invocations. Never evaluate shell content or inspect prompt text for flags.
export function launchModel(command?: string): string | undefined {
  if (!command || /[\r\n]/.test(command)) return
  const tokens: string[] = []
  const pattern = /(?:'[^']*'|"[^"$`\\]*"|[^\s'"$`;&|<>\\()])+/gy
  for (let i = 0; i < command.length;) {
    if (/\s/.test(command[i])) { i++; continue }
    pattern.lastIndex = i
    const token = pattern.exec(command)
    if (!token) return
    tokens.push(token[0].replace(/'([^']*)'|"([^"]*)"/g, (_, a, b) => a ?? b))
    i = pattern.lastIndex
  }
  if (!/(?:^|[\\/])agy(?:\.exe)?$/i.test(tokens[0] ?? '')) return
  let model: string | undefined
  for (let i = 1; i < tokens.length; i++) {
    const arg = tokens[i]
    if (arg === '--') break
    if (arg === '--model' || arg.startsWith('--model=')) {
      const id = (arg === '--model' ? tokens[++i] : arg.slice(8))?.toLowerCase()
      if (model || !id || !family(id)) return
      model = id
    } else if (/^(?:-p|-i|--(?:prompt|print|prompt-interactive|effort|agent|add-dir|mode|project|log-file|output-format|input-format|print-timeout|json-schema))$/.test(arg)) {
      i++
    } else if (!/^--(?:prompt|print|prompt-interactive|effort|agent|add-dir|mode|project|log-file|output-format|input-format|print-timeout|json-schema)=/.test(arg) && !/^--(?:dangerously-skip-permissions|sandbox|no-server|server|new-project|remote-control|disable-slash-commands)$/.test(arg)) {
      return
    }
  }
  return model
}

export function pool(entry: UsageEntry) {
  if (entry.provider !== 'antigravity') return
  return /^(gemini|3p)-(5h|weekly)$/.exec(entry.windowName)?.[1]
}

export function limit(settings: GuardSettings, id: string): number | undefined {
  const rules = settings.modelThresholds
  return rules[id] ?? rules[family(id) ?? '']
}

// A single rule can warn on a pool. Denying an unknown model requires full coverage.
export function limits(entry: UsageEntry, settings: GuardSettings): UsageEntry['limits'] {
  const group = pool(entry)
  if (!group) {
    const id = entry.provider === 'claude' ? 'anthropic' : entry.provider
    if (!['codex', 'anthropic', 'copilot'].includes(id)) return
    const value = limit(settings, id)
    if (value !== undefined) return { low: value, high: value, complete: true }
    return
  }
  const ids = group === 'gemini' ? ['gemini'] : ['claude', 'gpt']
  const values: number[] = []
  for (const [id, value] of Object.entries(settings.modelThresholds)) {
    if (ids.includes(family(id) ?? '')) values.push(value)
  }
  if (!values.length) return
  return {
    low: Math.min(...values),
    high: Math.max(...values),
    complete: ids.every(id => Object.hasOwn(settings.modelThresholds, id))
  }
}
