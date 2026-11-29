// Seeds the demo workspace: creates #standup, joins the bot, and posts one real
// @-mention from a teammate persona so the glasses have something that needs you.
import { readFileSync } from 'node:fs'
import { slackCall } from './slack.ts'
const t = JSON.parse(readFileSync(new URL('../../.secrets/tokens.json', import.meta.url), 'utf8'))
const name = process.argv[2] ?? 'daily-standup'
const text = process.argv[3] ?? `<@${t.userId}> is the payments retry fix ready to ship today? Need a yes or no before standup.`
const persona = process.argv[4] ?? 'Priya (PM)'
let id: string
try { id = (await slackCall('conversations.create', t.botToken, { name })).channel.id } catch {
  const list = await slackCall('conversations.list', t.botToken, { limit: 200 })
  id = list.channels.find((c: any) => c.name === name).id
  await slackCall('conversations.join', t.botToken, { channel: id }).catch(() => {})
}
await slackCall('conversations.invite', t.botToken, { channel: id, users: t.userId }).catch(() => {})
const r = await slackCall('chat.postMessage', t.botToken, { channel: id, text, username: persona, icon_emoji: ':woman_technologist:' })
console.log('seeded', name, r.ts)
