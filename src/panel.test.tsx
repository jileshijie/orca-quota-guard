import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { mockHost, mount } from 'orca/testing'
import * as panelModule from './panel'
import type { QuotaSnapshot } from './protocol'

const mockSnapshot: QuotaSnapshot = {
  enabled: true,
  status: 'triggered',
  minRemainingPercent: 10,
  providerFilter: 'all',
  actionMode: 'block',
  includeSession: true,
  includeWeekly: true,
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
    const view = await mount(panelModule, { host })
    assert.ok(view.find({ type: 'Heading', text: 'Quota Guard' }))
    assert.ok(view.find({ type: 'Badge', text: '已触发保护' }))
    assert.ok(view.find({ type: 'Badge', text: /剩余\s*10\s*%/ }))
    assert.equal(view.errors.length, 0)
    assert.equal(view.refusals.length, 0)
  })
})
