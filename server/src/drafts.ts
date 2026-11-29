// Reply drafts for one mention. Uses an LLM via OpenRouter when OPENROUTER_API_KEY is set,
// otherwise falls back to deterministic templates so the lens always has three options.
export interface Mention { from: string; text: string; channel: string }

const clean = (s: string): string => s.replace(/<@[A-Z0-9]+>/g, '').replace(/\s+/g, ' ').trim()

export const templateDrafts = (m: Mention): string[] => {
  const t = clean(m.text).toLowerCase()
  const asksStatus = /status|update|where|eta|done|ready|blocker/.test(t)
  const asksReview = /review|look|pr\b|approve|check/.test(t)
  const asksShip = /ship|ready|yes or no|go live|merge/.test(t)
  const first = asksShip
    ? `Yes. It's ready, shipping right after standup.`
    : asksReview
    ? `On it, reviewing now. Comments in 10 min.`
    : asksStatus
      ? `Done on my side. Shipping today, details in standup.`
      : `Got it, on it now.`
  return [first, `Walking into standup now, will cover it there.`, `Need 15 min, will reply with details after standup.`]
}

export const llmDrafts = async (m: Mention, key: string | undefined, fetchImpl: typeof fetch = fetch): Promise<string[]> => {
  if (key == null || key === '') return templateDrafts(m)
  try {
    const res = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'openai/gpt-4o-mini',
        temperature: 0.4,
        messages: [
          { role: 'system', content: 'You draft Slack replies for someone walking into standup who can only glance at smart glasses. Return exactly 3 replies, one per line, no numbering, each under 60 characters, first person, plain and specific. No emoji, no dashes.' },
          { role: 'user', content: `${m.from} in #${m.channel}: ${clean(m.text)}` },
        ],
      }),
      signal: AbortSignal.timeout(6000),
    })
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    const lines = (body.choices?.[0]?.message?.content ?? '').split('\n').map(l => l.replace(/^\s*[-*\d.)]+\s*/, '').replace(/^"|"$/g, '').trim()).filter(l => l.length > 0)
    return lines.length >= 3 ? lines.slice(0, 3).map(l => l.slice(0, 80)) : templateDrafts(m)
  } catch {
    return templateDrafts(m)
  }
}
