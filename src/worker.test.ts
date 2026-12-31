import { messages } from './i18n'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildDenyReason, DEFAULT_SETTINGS, findBlockingEntry, parseReadings } from './quota'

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
      DEFAULT_SETTINGS,
      '/tmp/readings.json',
      true,
      now * 1000
    )

    assert.equal(snapshot.status, 'triggered')
    assert.equal(snapshot.lowestRemainingPercent, 10)
    assert.deepEqual(snapshot.breachedKeys, ['local|antigravity|acc-1|gemini-5h'])

    const blocking = findBlockingEntry(snapshot, DEFAULT_SETTINGS, 'antigravity')
    assert.ok(blocking)
    assert.match(buildDenyReason(blocking, 10), /Left 10%/)
    assert.match(buildDenyReason(blocking, 10, messages('de-DE')), /Übrig 10%/)
    assert.match(buildDenyReason(blocking, 10, messages('ja-JP')), /残り 10%/)
    assert.match(buildDenyReason(blocking, 10, messages('zh-Hans')), /剩余 10%/)

    // Unrelated provider is not blocked
    assert.equal(findBlockingEntry(snapshot, DEFAULT_SETTINGS, 'codex'), null)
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
      DEFAULT_SETTINGS,
      '/tmp/readings.json',
      true,
      now * 1000
    )

    assert.equal(snapshot.status, 'ok')
    assert.equal(snapshot.lowestRemainingPercent, 85)
    assert.equal(findBlockingEntry(snapshot, DEFAULT_SETTINGS, 'codex'), null)
  })

  it('does not block when actionMode is notify', () => {
    const now = 1_798_100_000
    const settings = { ...DEFAULT_SETTINGS, actionMode: 'notify' as const }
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
    assert.equal(findBlockingEntry(snapshot, settings, 'codex'), null)
  })
})
