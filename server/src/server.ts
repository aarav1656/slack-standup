// Slack Standup proxy: Slack OAuth connect page, pairing code for the glasses,
// and a tiny JSON API the G2 app polls. Tokens live only in ../.secrets/tokens.json.
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { randomInt } from 'node:crypto'
import { slackCall, findMention } from './slack.ts'
import type { FoundMention } from './slack.ts'
import { llmDrafts } from './drafts.ts'

const PORT = Number(process.env.PORT ?? 8790)
const BASE = process.env.PUBLIC_URL ?? `http://localhost:${PORT}`
const SECRETS = new URL('../../.secrets/', import.meta.url)
const app = JSON.parse(readFileSync(new URL('app.json', SECRETS), 'utf8')) as { client_id: string; client_secret: string }
const TOKENS = new URL('tokens.json', SECRETS)
const LATE_TEXT = process.env.LATE_TEXT ?? "Running 5 min late to standup, start without me. Sent from my glasses."
const LATE_CHANNEL = process.env.LATE_CHANNEL ?? 'daily-standup'
const BOT_SCOPES = 'groups:read,channels:history,groups:history,chat:write,chat:write.customize,users:read,reactions:write,channels:read,channels:manage,channels:join'
const USER_SCOPES = 'channels:read,groups:read,channels:history,groups:history,chat:write,search:read,users:read,reactions:write'

interface Tokens { team: string; teamId: string; userId: string; userToken: string; botToken: string; userName?: string }
let tokens: Tokens | null = existsSync(TOKENS) ? JSON.parse(readFileSync(TOKENS, 'utf8')) : null
const pairCode = String(randomInt(1000, 9999))
let cache: { at: number; mention: FoundMention | null; drafts: string[] } = { at: 0, mention: null, drafts: [] }
const sent: { channel: string; ts: string; text: string; at: number }[] = []

const page = (body: string): string => `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Slack Standup</title>
<style>body{font:16px/1.5 -apple-system,system-ui,sans-serif;background:#0b0f0c;color:#e8f5ec;display:grid;place-items:center;min-height:100vh;margin:0}
.card{max-width:440px;padding:36px;border:1px solid #1f3a2a;border-radius:16px;background:#101712}
h1{font-size:22px;margin:0 0 8px}.code{font:700 44px/1 ui-monospace,monospace;letter-spacing:10px;color:#3dff8a;margin:18px 0}
.step{color:#9fb8a8;margin:6px 0}.ok{color:#3dff8a;font-weight:600}a.btn{display:inline-block;margin-top:18px;padding:12px 20px;background:#4a154b;color:#fff;border-radius:8px;text-decoration:none;font-weight:600}</style>
<div class=card>${body}</div>`

const json = (res: any, code: number, body: unknown): void => {
  res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' })
  res.end(JSON.stringify(body))
}
const readBody = async (req: any): Promise<any> => {
  let s = ''
  for await (const c of req) s += c
  try { return JSON.parse(s || '{}') } catch { return {} }
}

const refresh = async (force = false): Promise<void> => {
  if (tokens == null) return
  if (!force && Date.now() - cache.at < 4000) return
  const mention = await findMention(slackCall, tokens.userToken, tokens.userId)
  const same = mention != null && cache.mention != null && mention.ts === cache.mention.ts
  const drafts = mention == null ? [] : same ? cache.drafts : await llmDrafts({ from: mention.from, text: mention.text, channel: mention.channelName }, process.env.OPENROUTER_API_KEY)
  cache = { at: Date.now(), mention, drafts }
}

const channelId = async (name: string): Promise<string> => {
  const list = await slackCall('users.conversations', tokens!.userToken, { types: 'public_channel,private_channel', limit: 200 })
  const ch = (list.channels as { id: string; name: string }[]).find(c => c.name === name)
  if (ch == null) throw new Error(`#${name} not found`)
  return ch.id
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', BASE)
  try {
    if (req.method === 'OPTIONS') return json(res, 204, {})
    if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html' })
      return res.end(page(tokens == null
        ? `<h1>Connect Slack to your G2</h1><p class=step>1. Your glasses show this pairing code:</p><div class=code>${pairCode}</div><p class=step>2. Add Slack Standup to your workspace.</p><p class=step>3. Approve read and post for your account. Tokens stay on this server.</p><a class=btn href="/slack/install?code=${pairCode}">Add to Slack</a>`
        : `<h1>Connected</h1><p class=ok>${tokens.team} is paired with your G2.</p><p class=step>Signed in as ${tokens.userName ?? tokens.userId}. Your glasses now show the one mention that needs you.</p>`))
    }
    if (url.pathname === '/slack/install') {
      const q = new URLSearchParams({ client_id: app.client_id, scope: BOT_SCOPES, user_scope: USER_SCOPES, redirect_uri: `${BASE}/slack/oauth/callback`, state: url.searchParams.get('code') ?? '' })
      res.writeHead(302, { location: `https://slack.com/oauth/v2/authorize?${q}` })
      return res.end()
    }
    if (url.pathname === '/slack/oauth/callback') {
      if (url.searchParams.get('state') !== pairCode) throw new Error('pairing code mismatch')
      const r = await fetch('https://slack.com/api/oauth.v2.access', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: app.client_id, client_secret: app.client_secret, code: url.searchParams.get('code') ?? '', redirect_uri: `${BASE}/slack/oauth/callback` }),
      }).then(r => r.json()) as any
      if (r.ok !== true) throw new Error(`oauth: ${r.error}`)
      tokens = { team: r.team.name, teamId: r.team.id, userId: r.authed_user.id, userToken: r.authed_user.access_token, botToken: r.access_token }
      try { const u = await slackCall('users.info', tokens.botToken, { user: tokens.userId }); tokens.userName = u.user?.profile?.real_name || u.user?.name } catch { /* optional */ }
      writeFileSync(TOKENS, JSON.stringify(tokens), { mode: 0o600 })
      res.writeHead(302, { location: '/' })
      return res.end()
    }
    if (url.pathname === '/api/state') {
      if (tokens == null) return json(res, 200, { paired: false, pairCode, connectUrl: BASE.replace(/^https?:\/\//, '') })
      await refresh(url.searchParams.has('force'))
      return json(res, 200, { paired: true, team: tokens.team, user: tokens.userName, mention: cache.mention, drafts: cache.drafts })
    }
    if (url.pathname === '/api/reply' && req.method === 'POST') {
      const b = await readBody(req)
      const r = await slackCall('chat.postMessage', tokens!.userToken, { channel: b.channel, thread_ts: b.thread_ts, text: b.text })
      sent.push({ channel: r.channel, ts: r.ts, text: b.text, at: Date.now() })
      cache.at = 0
      return json(res, 200, { ok: true, channel: r.channel, ts: r.ts })
    }
    if (url.pathname === '/api/late' && req.method === 'POST') {
      const ch = await channelId(LATE_CHANNEL)
      const r = await slackCall('chat.postMessage', tokens!.userToken, { channel: ch, text: LATE_TEXT })
      sent.push({ channel: r.channel, ts: r.ts, text: LATE_TEXT, at: Date.now() })
      return json(res, 200, { ok: true, channel: r.channel, ts: r.ts, text: LATE_TEXT })
    }
    if (url.pathname === '/api/undo' && req.method === 'POST') {
      const b = await readBody(req)
      await slackCall('chat.delete', tokens!.userToken, { channel: b.channel, ts: b.ts })
      cache.at = 0
      return json(res, 200, { ok: true })
    }
    json(res, 404, { error: 'not found' })
  } catch (e) {
    json(res, 500, { error: (e as Error).message })
  }
}).listen(PORT, () => console.log(`slack-standup on ${BASE}  pair code ${pairCode}`))
