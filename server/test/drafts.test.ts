import { test } from 'node:test'
import assert from 'node:assert/strict'
import { templateDrafts, llmDrafts } from '../src/drafts.ts'
import { findMention } from '../src/slack.ts'

const m = { from: 'Priya (PM)', text: '<@U1> is the payments retry fix ready to ship today?', channel: 'daily-standup' }
test('a ship question gets a yes-first draft and three options', () => {
  const d = templateDrafts(m)
  assert.equal(d.length, 3)
  assert.match(d[0], /^Yes/)
})
test('no key falls back to templates', async () => assert.deepEqual(await llmDrafts(m, undefined), templateDrafts(m)))
test('an LLM failure falls back to templates', async () => {
  const bad = (async () => { throw new Error('402') }) as unknown as typeof fetch
  assert.deepEqual(await llmDrafts(m, 'k', bad), templateDrafts(m))
})
test('findMention returns the newest unanswered @-mention and skips answered ones', async () => {
  const call = async (method: string): Promise<any> => {
    if (method === 'users.conversations') return { channels: [{ id: 'C1', name: 'daily-standup' }, { id: 'C2', name: 'social' }] }
    if (method === 'conversations.history') return { messages: [{ ts: '20.0', text: 'hi <@U1>', username: 'Mei', reply_users: ['U1'] }, { ts: '10.0', text: '<@U1> ship?', username: 'Priya (PM)' }] }
    return {}
  }
  const r = await findMention(call, 't', 'U1', 30_000)
  assert.equal(r?.ts, '10.0')
  assert.equal(r?.from, 'Priya (PM)')
})
