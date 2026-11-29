import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, reduce } from '../src/state.ts'
import { render, MAX_CHARS, MAX_LINES } from '../src/view.ts'

const m = { channel: 'C1', channelName: 'daily-standup', ts: '1.0', thread_ts: '1.0', from: 'Priya (PM)', text: '<@U1> is the payments retry fix ready to ship today?', ageSec: 30 }
const drafts = ['Yes, ships today.', 'Walking in, will cover it.', 'Need 15 min.']
const fed = reduce(initial, { type: 'feed', team: 'Kamal Builds', mention: m, drafts })

test('a mention lands on the MENTION screen', () => assert.equal(fed.screen, 'mention'))
test('tap opens drafts, swipe cycles, tap sends the chosen draft in thread', () => {
  let s = reduce(fed, { type: 'tap' })
  s = reduce(s, { type: 'swipe', dir: 'down' })
  assert.equal(s.draftIx, 1)
  s = reduce(s, { type: 'tap' })
  assert.deepEqual(s.effect, { type: 'reply', channel: 'C1', thread_ts: '1.0', text: drafts[1], where: '#daily-standup' })
})
test('double tap inside 5s undoes, after 5s the mention is cleared', () => {
  let s = reduce(reduce(fed, { type: 'tap' }), { type: 'tap' })
  s = reduce(s, { type: 'posted', channel: 'C1', ts: '2.0', text: drafts[0], where: '#daily-standup', at: 1000 })
  assert.equal(s.screen, 'sent')
  const undo = reduce(s, { type: 'double' })
  assert.deepEqual(undo.effect, { type: 'undo', channel: 'C1', ts: '2.0' })
  const later = reduce(s, { type: 'tick', now: 6100 })
  assert.equal(later.screen, 'idle')
})
test('swipe on a mention offers the running-late preset', () => {
  const s = reduce(reduce(fed, { type: 'swipe', dir: 'down' }), { type: 'tap' })
  assert.deepEqual(s.effect, { type: 'late' })
})
test('every screen fits the lens', () => {
  for (const screen of ['pair', 'idle', 'mention', 'draft', 'late', 'sending', 'sent', 'undone', 'error'] as const) {
    const out = render({ ...fed, screen, error: 'x'.repeat(200), sent: { channel: 'C', ts: '1', text: 'y '.repeat(80), where: '#daily-standup', at: 0 } }, 0)
    const lines = out.split('\n')
    assert.ok(lines.length <= MAX_LINES, screen)
    for (const l of lines) assert.ok(l.length <= MAX_CHARS, `${screen}: ${l}`)
  }
})
