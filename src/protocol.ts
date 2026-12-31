// Shared panel <-> worker protocol and snapshot types.
export type ActionMode = 'block' | 'notify'
export type ProviderFilter = 'all' | 'antigravity' | 'codex' | 'claude' | 'copilot'

export interface UsageEntry {
  key: string
  provider: string
  account: string
  windowName: string
  windowMinutes: number | null
  usedPercent: number
  remainingPercent: number
  sampledAtMs: number
  resetAtMs: number | null
  isLatestForWindow: boolean
  isBreached: boolean
}

export interface GuardSettings {
  minRemainingPercent: number
  providerFilter: ProviderFilter
  actionMode: ActionMode
  includeSession: boolean
  includeWeekly: boolean
  pollIntervalSeconds: number
}

export interface QuotaSnapshot {
  enabled: boolean
  status: 'ok' | 'triggered' | 'paused' | 'error'
  minRemainingPercent: number
  providerFilter: ProviderFilter
  actionMode: ActionMode
  includeSession: boolean
  includeWeekly: boolean
  pollIntervalSeconds: number
  lowestRemainingPercent: number | null
  breachedKeys: string[]
  entries: UsageEntry[]
  readingsPath: string
  checkedAtMs: number
  error?: string
}

declare module 'orca' {
  interface PluginRequests {
    'quota.getState': { output: QuotaSnapshot }
    'quota.refresh': { output: QuotaSnapshot }
    'quota.setEnabled': { input: { enabled: boolean }; output: QuotaSnapshot }
    'quota.setThreshold': { input: { minRemainingPercent: number }; output: QuotaSnapshot }
    'quota.resetAlerts': { output: { ok: boolean } }
  }
  interface PluginPanelEvents {
    'quota.updated': QuotaSnapshot
  }
}
