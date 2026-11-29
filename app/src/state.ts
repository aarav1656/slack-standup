// Pure state machine for the lens. main.ts feeds it events and runs its effects.
export interface Mention { channel: string; channelName: string; ts: string; thread_ts: string; from: string; text: string; ageSec: number }
export type Screen = 'pair' | 'idle' | 'mention' | 'draft' | 'late' | 'sending' | 'sent' | 'undone' | 'error'
export interface Sent { channel: string; ts: string; text: string; where: string; at: number }
export interface State {
  screen: Screen
  pairCode: string
  connectUrl: string
  team: string
  mention: Mention | null
  drafts: string[]
  draftIx: number
  sent: Sent | null
  error: string
  handled: string[]
  effect: Effect
}
export type Effect =
  | null
  | { type: 'reply'; channel: string; thread_ts: string; text: string; where: string }
  | { type: 'late' }
  | { type: 'undo'; channel: string; ts: string }
export type Event =
  | { type: 'unpaired'; pairCode: string; connectUrl: string }
  | { type: 'feed'; team: string; mention: Mention | null; drafts: string[] }
  | { type: 'tap' }
  | { type: 'double' }
  | { type: 'swipe'; dir: 'up' | 'down' }
  | { type: 'posted'; channel: string; ts: string; text: string; where: string; at: number; late?: boolean }
  | { type: 'failed'; error: string }
  | { type: 'tick'; now: number }

export const UNDO_MS = 5000
export const LATE_TEXT = "Running 5 min late to standup, start without me."

export const initial: State = { screen: 'pair', pairCode: '', connectUrl: '', team: '', mention: null, drafts: [], draftIx: 0, sent: null, error: '', handled: [], effect: null }

export const reduce = (s0: State, e: Event): State => {
  const s = { ...s0, effect: null as Effect }
  switch (e.type) {
    case 'unpaired':
      return { ...s, screen: 'pair', pairCode: e.pairCode, connectUrl: e.connectUrl }
    case 'feed': {
      const m = e.mention != null && !s.handled.includes(e.mention.ts) ? e.mention : null
      const next = { ...s, team: e.team, drafts: e.drafts.length > 0 ? e.drafts : s.drafts }
      if (s.screen === 'pair' || s.screen === 'idle') return { ...next, mention: m, screen: m != null ? 'mention' : 'idle', draftIx: 0 }
      if (s.screen === 'mention') return m == null ? { ...next, mention: null, screen: 'idle' } : { ...next, mention: m }
      return { ...next, mention: s.mention ?? m }
    }
    case 'tap':
      if (s.screen === 'mention') return { ...s, screen: 'draft', draftIx: 0 }
      if (s.screen === 'draft' && s.mention != null && s.drafts.length > 0)
        return { ...s, screen: 'sending', effect: { type: 'reply', channel: s.mention.channel, thread_ts: s.mention.thread_ts, text: s.drafts[s.draftIx], where: `#${s.mention.channelName}` } }
      if (s.screen === 'late') return { ...s, screen: 'sending', effect: { type: 'late' } }
      if (s.screen === 'error' || s.screen === 'undone') return { ...s, screen: s.mention != null ? 'mention' : 'idle' }
      return s
    case 'double':
      if (s.screen === 'sent' && s.sent != null) return { ...s, screen: 'sending', effect: { type: 'undo', channel: s.sent.channel, ts: s.sent.ts } }
      if (s.screen === 'draft' || s.screen === 'late') return { ...s, screen: s.mention != null ? 'mention' : 'idle' }
      return s
    case 'swipe':
      if (s.screen === 'draft' && s.drafts.length > 0) {
        const n = s.drafts.length
        return { ...s, draftIx: (s.draftIx + (e.dir === 'down' ? 1 : n - 1)) % n }
      }
      if (s.screen === 'mention' || s.screen === 'idle') return { ...s, screen: 'late' }
      return s
    case 'posted':
      if (s0.sent != null && s0.screen === 'sending' && e.ts === '') {
        // undo confirmed
        return { ...s, screen: 'undone', sent: null, handled: s.handled.filter(h => h !== s.mention?.ts) }
      }
      return { ...s, screen: 'sent', sent: { channel: e.channel, ts: e.ts, text: e.text, where: e.where, at: e.at }, handled: s.mention != null && !e.late ? [...s.handled, s.mention.ts] : s.handled }
    case 'failed':
      return { ...s, screen: 'error', error: e.error }
    case 'tick':
      if (s.screen === 'sent' && s.sent != null && e.now - s.sent.at >= UNDO_MS) {
        const mention = s.mention != null && s.handled.includes(s.mention.ts) ? null : s.mention
        return { ...s, screen: mention != null ? 'mention' : 'idle', mention, sent: null }
      }
      return s
  }
}
