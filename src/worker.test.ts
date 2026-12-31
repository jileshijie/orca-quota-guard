import { mockHost, mountWorker } from 'orca/testing'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { startGuard } from './worker'
import { launchModel, readRules } from './modelRules'
import { messages } from './i18n'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildDenyReason, DEFAULT_SETTINGS, decideGuard, parseReadings } from './quota'

describe('quota guard logic', () => {
  it('triggers when remaining quota is at or below 10%', () => {
    const now = 1_798_100_000
    const snapshot = parseReadings(
      {
        version: 1,
        series: {
          'local|antigravity|acc-1|gemini-5h': {
            windowMinutes: 300,
            points: [[now, 90, now + 3600]]
          },
          'local|antigravity|acc-1|gemini-weekly': {
            windowMinutes: 10080,
            points: [[now, 50, now + 86400]]
          }
        }
      },
      { ...DEFAULT_SETTINGS, modelThresholds: { gemini: 10 } },
      '/tmp/readings.json',
      true,
      now * 1000
    )

    assert.equal(snapshot.status, 'triggered')
    assert.equal(snapshot.lowestRemainingPercent, 10)
    assert.deepEqual(snapshot.breachedKeys, ['local|antigravity|acc-1|gemini-5h'])

    const blocking = decideGuard(snapshot, 'antigravity', 'gemini-4-neon')?.entry
    assert.ok(blocking)
    assert.match(buildDenyReason(blocking, 10), /Left 10%/)
    assert.match(buildDenyReason(blocking, 10, messages('de-DE')), /Übrig 10%/)
    assert.match(buildDenyReason(blocking, 10, messages('ja-JP')), /残り 10%/)
    assert.match(buildDenyReason(blocking, 10, messages('zh-Hans')), /剩余 10%/)

    // Unrelated provider is not blocked
    assert.equal(decideGuard(snapshot, 'codex'), undefined)
  })

  it('picks the most recently sampled account per provider and window', () => {
    const now = 1_798_100_000
    const snapshot = parseReadings(
      {
        version: 1,
        series: {
          'local|codex|old-acc|session': {
            windowMinutes: 300,
            points: [[now - 600, 100, now + 3600]]
          },
          'local|codex|new-acc|session': {
            windowMinutes: 300,
            points: [[now, 15, now + 3600]]
          }
        }
      },
      { ...DEFAULT_SETTINGS, modelThresholds: { codex: 10 } },
      '/tmp/readings.json',
      true,
      now * 1000
    )

    assert.equal(snapshot.status, 'ok')
    assert.equal(snapshot.lowestRemainingPercent, 85)
    assert.equal(decideGuard(snapshot, 'codex'), undefined)
  })

  it('does not block when actionMode is notify', () => {
    const now = 1_798_100_000
    const settings = { ...DEFAULT_SETTINGS, modelThresholds: { codex: 10 }, actionMode: 'notify' as const }
    const snapshot = parseReadings(
      {
        version: 1,
        series: {
          'local|codex|acc-1|session': {
            windowMinutes: 300,
            points: [[now, 95, now + 3600]]
          }
        }
      },
      settings,
      '/tmp/readings.json',
      true,
      now * 1000
    )

    assert.equal(snapshot.status, 'triggered')
    assert.equal(decideGuard(snapshot, 'codex'), undefined)
  })
})

describe('model-aware quota guard', () => {
  const rules = { gemini: 5, 'gemini-4-neon-high': 20, claude: 15, gpt: 3, codex: 30 }
  function readings(gemini: number, shared: number) {
    return { series: {
      'local|antigravity|a|gemini-5h': { points: [[1, 100 - gemini, null] as [number, number, null]] },
      'local|antigravity|a|3p-weekly': { points: [[1, 100 - shared, null] as [number, number, null]] },
      'local|codex|a|session': { points: [[1, 70, null] as [number, number, null]] }
    } }
  }
  const settings = { ...DEFAULT_SETTINGS, modelThresholds: rules }
  const snapshot = parseReadings(readings(20, 8), settings, '', true)

  it('parses quoted flags, ignoring text, ambiguity, shell variables and other executables', () => {
    assert.equal(launchModel("'/bin/agy' '--model' 'gemini-4-neon' '--effort' 'high'"), 'gemini-4-neon')
    assert.equal(launchModel('agy --model="claude-opus-5-5-high"'), 'claude-opus-5-5-high')
    for (const command of ['agy -p "--model gpt-5"', 'agy -- --model gpt-5', 'agy --model $MODEL',
      'agy --model gpt-5 --model gemini-4', 'agy --model other', 'echo agy --model claude',
      'agy --model gemini-4; agy --model gpt-5', 'agy --prompt "--model" gpt-5']) {
      assert.equal(launchModel(command), undefined, command)
    }
  })

  it('uses exact ID before family and applies independent limits to shared balances', () => {
    assert.equal(decideGuard(snapshot, 'agy', 'gemini-4-neon-high')?.threshold, 20)
    assert.equal(decideGuard(snapshot, 'agy', 'gemini-4-carbon-high'), undefined)
    assert.equal(decideGuard(snapshot, 'agy', 'claude-sonnet-5-5-high')?.deny, true)
    assert.equal(decideGuard(snapshot, 'agy', 'gpt-5'), undefined)
    assert.equal(decideGuard(snapshot, 'codex')?.threshold, 30)
    assert.equal(decideGuard(snapshot, 'claude'), undefined)
    assert.equal(decideGuard(snapshot, null)?.deny, false)
    assert.equal(decideGuard({ ...snapshot, enabled: false }, 'agy', 'claude'), undefined)
    assert.equal(decideGuard({ ...snapshot, providerFilter: 'antigravity' }, 'codex'), undefined)
    assert.equal(decideGuard({ ...snapshot, includeWeekly: false }, 'agy', 'claude'), undefined)
  })

  it('only denies unknown models with complete evidence across both pools and all overrides', () => {
    const test = (g: number, s: number) => decideGuard(parseReadings(readings(g, s), settings, '', true), 'agy')
    assert.equal(test(5, 4)?.deny, false)
    assert.equal(test(6, 0)?.deny, false)
    assert.equal(test(5, 3)?.deny, true)
    const partial = parseReadings(readings(0, 0), { ...settings, includeWeekly: false }, '', true)
    assert.equal(decideGuard(partial, 'agy')?.deny, false)
    assert.deepEqual(readRules({ ...rules, unknown: 5, 'claude-x': 51, copilot: -2, anthropic: '1' }), rules)
  })

  it('does not extend a rule to a sibling or assume complete coverage', () => {
    const modelThresholds = { claude: 10, 'gemini-4-neon-high': 5 }
    const state = parseReadings(readings(0, 0), { ...DEFAULT_SETTINGS, modelThresholds }, '', true)
    assert.equal(decideGuard(state, 'agy', 'claude-sonnet')?.deny, true)
    assert.equal(decideGuard(state, 'agy', 'gpt-5'), undefined)
    assert.equal(decideGuard(state, 'agy', 'gemini-4-neon-high')?.deny, true)
    assert.equal(decideGuard(state, 'agy', 'gemini-4-carbon-high'), undefined)
    assert.equal(decideGuard(state, 'agy')?.deny, false)
    assert.equal(decideGuard(state, 'codex'), undefined)
    for (const missing of ['gemini', 'claude', 'gpt']) {
      const partial = Object.fromEntries(Object.entries(rules).filter(([key]) => key !== missing))
      const result = parseReadings(readings(0, 0), { ...settings, modelThresholds: partial }, '', true)
      assert.equal(decideGuard(result, 'agy')?.deny, false)
    }
  })

  it('ignores legacy global settings even at zero and sends no notifications', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'quota-test-'))
    const file = join(dir, 'usage.json')
    const host = mockHost({ settings: { minRemainingPercent: 50 }, storage: { modelThresholds: {} } })
    await writeFile(file, JSON.stringify(readings(0, 0)))
    const worker = await mountWorker({ default: api => startGuard(api, file) }, { host })
    try {
      const state = await worker.request('quota.refresh')
      assert.equal(state.entries.length, 3)
      // The Orca panel bridge rejects undefined object fields.
      assert.deepEqual(JSON.parse(JSON.stringify(state)), state)
      assert.equal(state.lowestRemainingPercent, null)
      assert.equal(state.status, 'ok')
      assert.deepEqual(state.breachedKeys, [])
      for (const agent of ['antigravity', 'codex']) {
        const launch = await worker.hooks.fire('agent.launch.before', {
          agent, command: 'agy --model claude-opus', workspaceId: null, workspaceKind: null, env: {}
        })
        assert.equal(launch.kind, 'continue')
        const prompt = await worker.hooks.fire('agent.prompt.before', {
          agent, terminalId: 'term', prompt: 'test', inputKind: 'orchestration'
        })
        assert.equal(prompt.kind, 'continue')
      }
      assert.deepEqual(host.callsOf('notifications.show'), [])
      assert.deepEqual(worker.refusals, [])
    } finally {
      await worker.deactivate()
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('checks real hook payloads without reusing a launch model or reading model flags from prompts', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'quota-test-'))
    const file = join(dir, 'usage.json')
    try {
      await writeFile(file, JSON.stringify(readings(80, 0)))
      const host = mockHost({ storage: { modelThresholds: rules } })
      const worker = await mountWorker({ default: api => startGuard(api, file) }, { host })
      try {
        const state = await worker.request('quota.refresh')
        assert.deepEqual(state.modelThresholds, rules)
        const launch = (command: string) => worker.hooks.fire('agent.launch.before', {
          agent: 'antigravity', workspaceId: null, workspaceKind: null, terminalId: 'term', command, env: {}
        })
        assert.equal((await launch('agy --model claude-opus-5-5-high')).kind, 'deny')
        assert.equal((await launch('agy --model gemini-4-neon-high')).kind, 'continue')
        const prompt = () => worker.hooks.fire('agent.prompt.before', {
          agent: 'antigravity', terminalId: 'term', prompt: '--model claude', inputKind: 'orchestration'
        })
        assert.equal((await prompt()).kind, 'continue')
        await writeFile(file, JSON.stringify(readings(0, 0)))
        await worker.request('quota.refresh')
        assert.equal((await prompt()).kind, 'deny')
        assert.deepEqual(worker.refusals, [])
      } finally {
        await worker.deactivate()
      }
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
