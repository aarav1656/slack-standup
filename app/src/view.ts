// Pure lens renderers for the 576x288 monochrome G2 display: max 9 lines x 44 chars.
import type { State } from './state.ts'
import { UNDO_MS } from './state.ts'
export const MAX_LINES = 9
export const MAX_CHARS = 44

export const wrap = (text: string, width = MAX_CHARS): string[] => {
  const out: string[] = []
  let line = ''
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (line === '') line = w
    else if (line.length + 1 + w.length <= width) line += ` ${w}`
    else { out.push(line); line = w }
    while (line.length > width) { out.push(line.slice(0, width)); line = line.slice(width) }
  }
  if (line !== '') out.push(line)
  return out
}
const fit = (lines: string[]): string => lines.map(l => l.slice(0, MAX_CHARS)).slice(0, MAX_LINES).join('\n')
const clean = (t: string): string => t.replace(/<@[A-Z0-9]+>/g, '@you').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
const ago = (sec: number): string => (sec < 60 ? 'just now' : sec < 3600 ? `${Math.floor(sec / 60)}m ago` : `${Math.floor(sec / 3600)}h ago`)
const rule = '-'.repeat(MAX_CHARS)

export const render = (s: State, now = Date.now()): string => {
  const m = s.mention
  switch (s.screen) {
    case 'pair':
      return fit(['SLACK STANDUP', rule, 'Pair your Slack workspace', '', `CODE  ${s.pairCode || '....'}`, '', `open ${s.connectUrl || 'the connect page'}`, 'and press Add to Slack'])
    case 'idle':
      return fit(['SLACK STANDUP', rule, `${s.team || 'Slack'}  connected`, '', 'Nothing needs you right now.', '', 'swipe: post "5 min late" to standup'])
    case 'mention':
      if (m == null) return fit(['SLACK STANDUP', rule, 'Nothing needs you right now.'])
      return fit([`NEEDS YOU  #${m.channelName}  ${ago(m.ageSec)}`, rule, `${m.from}:`, ...wrap(clean(m.text)).slice(0, 4), rule, 'tap: reply   swipe: running late'])
    case 'draft': {
      const d = s.drafts[s.draftIx] ?? ''
      return fit([`REPLY ${s.draftIx + 1}/${s.drafts.length}  to ${m?.from ?? ''}`, rule, ...wrap(`"${d}"`).slice(0, 4), '', rule, 'tap: send   swipe: next   2x: back'])
    }
    case 'late':
      return fit(['RUNNING LATE', rule, 'Post to #daily-standup:', ...wrap('"Running 5 min late to standup, start without me."'), '', rule, 'tap: post   2x: back'])
    case 'sending':
      return fit(['SENDING...', rule, 'talking to Slack'])
    case 'sent': {
      const left = s.sent != null ? Math.max(0, Math.ceil((UNDO_MS - (now - s.sent.at)) / 1000)) : 0
      return fit([`SENT to ${s.sent?.where ?? 'Slack'}`, rule, ...wrap(`"${s.sent?.text ?? ''}"`).slice(0, 4), '', rule, `2x: undo (${left}s)`])
    }
    case 'undone':
      return fit(['UNDONE', rule, 'Message deleted from Slack.', '', 'tap: back'])
    case 'error':
      return fit(['SLACK ERROR', rule, ...wrap(s.error).slice(0, 4), '', 'tap: back'])
  }
}
