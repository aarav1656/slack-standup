// Thin Slack Web API client: only the calls Slack Standup needs.
export type Call = (method: string, token: string, params?: Record<string, unknown>) => Promise<Record<string, any>>

export const slackCall: Call = async (method, token, params = {}) => {
  const res = await fetch(`https://slack.com/api/${method}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString(),
  })
  const body = (await res.json()) as Record<string, any>
  if (body.ok !== true) throw new Error(`${method}: ${body.error ?? res.status}`)
  return body
}

export interface FoundMention { channel: string; channelName: string; ts: string; thread_ts: string; user: string; from: string; text: string; ageSec: number }

// Newest message in any channel the user belongs to that @-mentions them and that they have not answered.
export const findMention = async (call: Call, userToken: string, userId: string, now = Date.now()): Promise<FoundMention | null> => {
  const list = await call('users.conversations', userToken, { types: 'public_channel,private_channel', limit: 100, exclude_archived: true })
  let best: FoundMention | null = null
  for (const ch of list.channels as { id: string; name: string }[]) {
    const hist = await call('conversations.history', userToken, { channel: ch.id, limit: 30 })
    for (const msg of hist.messages as any[]) {
      if (typeof msg.text !== 'string' || !msg.text.includes(`<@${userId}>`)) continue
      if (msg.user === userId) continue
      if ((msg.reply_users ?? []).includes(userId)) continue
      const tsMs = Number(msg.ts) * 1000
      if (best == null || Number(msg.ts) > Number(best.ts)) {
        best = {
          channel: ch.id,
          channelName: ch.name,
          ts: msg.ts,
          thread_ts: msg.thread_ts ?? msg.ts,
          user: msg.user ?? msg.bot_id ?? '',
          from: msg.username ?? msg.user_profile?.real_name ?? msg.user ?? 'someone',
          text: msg.text,
          ageSec: Math.max(0, Math.round((now - tsMs) / 1000)),
        }
      }
      break
    }
  }
  if (best != null && best.from.startsWith('U')) {
    try {
      const u = await call('users.info', userToken, { user: best.from })
      best.from = u.user?.profile?.real_name || u.user?.name || best.from
    } catch { /* keep id */ }
  }
  return best
}
