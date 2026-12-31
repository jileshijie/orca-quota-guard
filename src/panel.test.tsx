import { readRules } from './modelRules'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { mockHost, mount } from 'orca/testing'
import * as panelModule from './panel'
import type { QuotaSnapshot } from './protocol'

const mockSnapshot: QuotaSnapshot = {
  enabled: true,
  modelThresholds: {},
  status: 'triggered',
  providerFilter: 'all',
  actionMode: 'block',
  includeSession: true,
  includeWeekly: true,
  pollIntervalSeconds: 60,
  lowestRemainingPercent: 10,
  breachedKeys: ['local|antigravity|acc-1|gemini-5h'],
  entries: [
    {
      key: 'local|antigravity|acc-1|gemini-5h',
      provider: 'antigravity',
      account: 'acc-1',
      windowName: 'gemini-5h',
      windowMinutes: 300,
      usedPercent: 90,
      remainingPercent: 10,
      sampledAtMs: Date.now(),
      resetAtMs: null,
      isLatestForWindow: true,
      isBreached: true
    }
  ],
  readingsPath: '/tmp/orca-usage-readings.json',
  checkedAtMs: Date.now()
}

describe('Quota Guard panel', () => {
  it('renders triggered state and remaining percentage', async () => {
    const host = mockHost({
      requests: {
        'quota.getState': () => mockSnapshot
      }
    })
    const view = await mount(panelModule, { host, locale: 'zh-CN' })
    assert.ok(view.find({ type: 'Heading', text: 'Quota Guard' }))
    assert.ok(view.find({ type: 'Badge', text: '已触发保护' }))
    assert.ok(view.find({ type: 'Badge', text: /剩余\s*10\s*%/ }))
    assert.equal(view.errors.length, 0)
    assert.equal(view.refusals.length, 0)
  })

  it('puts exhausted Claude / GPT weekly first and keeps all four balances separate', async () => {
    const entries = ['gemini-5h', '3p-5h', 'gemini-weekly', '3p-weekly'].map((windowName, i) => ({
      ...mockSnapshot.entries[0],
      key: 'local|antigravity|acc-1|' + windowName,
      windowName,
      windowMinutes: windowName.endsWith('weekly') ? 10080 : 300,
      usedPercent: [29, 12, 75, 100][i],
      remainingPercent: [71, 88, 25, 0][i],
      resetAtMs: i === 3 ? 1799075684000 : null,
      isBreached: i === 3
    }))
    const host = mockHost({
      requests: {
        'quota.getState': () => ({ ...mockSnapshot, entries, breachedKeys: [entries[3].key], lowestRemainingPercent: 0 })
      }
    })
    const view = await mount(panelModule, { host, locale: 'zh-CN' })
    assert.deepEqual(view.findAll({ type: 'Card' }).map(card => card.props.title).slice(1),
      ['Antigravity · Claude / GPT', 'Antigravity · Gemini'])
    assert.equal(view.find({ type: 'Badge', text: /已耗尽.*0/ })?.props.tone, 'danger')
    assert.deepEqual(view.findAll({ type: 'Progress' }).map(bar => bar.props.value), [100, 12, 75, 29])
    assert.equal(view.findAll({ type: 'Text', text: '每周' }).length, 2)
    assert.ok(view.find({ type: 'Text', text: /重置时间/ }))
    assert.deepEqual(view.errors, [])
    assert.deepEqual(view.refusals, [])
  })

  for (const [locale, stored, refresh, weekly, action] of [
    ['en-US', 'en', 'Refresh', 'Weekly', 'Action'],
    ['zh-Hans-CN', 'zh-CN', '刷新', '每周', '触发动作'],
    ['ja-JP', 'ja', '更新', '週間', '動作'],
    ['de-DE', 'de', 'Aktualisieren', 'Wöchentlich', 'Aktion'],
    ['fr-FR', 'en', 'Refresh', 'Weekly', 'Action']
  ]) {
    it(`localizes the panel and syncs ${locale}`, async () => {
      const entry = { ...mockSnapshot.entries[0], windowName: '3p-weekly', resetAtMs: 1799075684000 }
      const host = mockHost({ requests: { 'quota.getState': () => ({ ...mockSnapshot, entries: [entry] }) } })
      const view = await mount(panelModule, { host, locale })
      assert.equal(host.data().storage.uiLocale, stored)
      assert.ok(view.find({ type: 'Button', text: refresh }))
      assert.ok(view.find({ type: 'Text', text: weekly }))
      const date = new Date(entry.resetAtMs).toLocaleString(stored)
      assert.ok(view.findAll({ type: 'Text' }).some(item => item.text?.includes(date)))
      await view.toggle(view.findAll({ type: 'Collapsible' })[1])
      await view.select({ type: 'Select', label: action }, 'notify')
      assert.equal(host.data().settings.actionMode, 'notify')
      assert.deepEqual(view.errors, [])
      assert.deepEqual(view.refusals, [])
    })
  }
})

it('saves an exact Antigravity override and resets it back to display only', async () => {
  const host = mockHost({ requests: {
    'quota.getState': () => ({ ...mockSnapshot, status: 'ok', lowestRemainingPercent: null }),
    'quota.refresh': () => ({ ...mockSnapshot, modelThresholds: readRules(host.data().storage.modelThresholds) })
  } })
  const view = await mount(panelModule, { host, locale: 'en' })
  assert.equal(view.findAll({ type: 'Slider' }).length, 0)
  assert.ok(view.find({ type: 'Badge', text: 'Display only' }))
  await view.toggle({ type: 'Collapsible', label: 'Model thresholds' })
  await view.select({ type: 'Select', label: 'Model thresholds' }, 'exact')
  await view.type({ type: 'Input' }, 'gemini-4-neon-high')
  await view.slide({ type: 'Slider', label: 'Remaining threshold' }, 17)
  await view.press({ type: 'Button', text: 'Save' })
  assert.deepEqual(host.data().storage.modelThresholds, { 'gemini-4-neon-high': 17 })
  await view.press({ type: 'Button', text: 'Reset' })
  assert.deepEqual(host.data().storage.modelThresholds, {})
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
})
