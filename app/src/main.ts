// SDK glue: bridge lifecycle, polling the Slack Standup server, gestures, effects.
import { waitForEvenAppBridge, TextContainerProperty, CreateStartUpPageContainer, TextContainerUpgrade, OsEventTypeList } from '@evenrealities/even_hub_sdk'
import { initial, reduce, LATE_TEXT } from './state.ts'
import type { State, Event, Effect } from './state.ts'
import { render } from './view.ts'

const API = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8790'
const POLL_MS = 3000
const SWIPE_GATE_MS = 700

const bridge = await waitForEvenAppBridge()
let state: State = initial
let last = ''
let lastSwipe = 0

const draw = (): void => {
  const content = render(state)
  if (content === last) return
  last = content
  void bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: 1, containerName: 'lens', content }))
}
const apply = (e: Event): void => {
  state = reduce(state, e)
  void run(state.effect)
  draw()
}
const post = async (path: string, body: unknown): Promise<any> => {
  const res = await fetch(`${API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`)
  return j
}
const run = async (effect: Effect): Promise<void> => {
  if (effect == null) return
  try {
    if (effect.type === 'reply') {
      const r = await post('/api/reply', effect)
      apply({ type: 'posted', channel: r.channel, ts: r.ts, text: effect.text, where: effect.where, at: Date.now() })
    } else if (effect.type === 'late') {
      const r = await post('/api/late', {})
      apply({ type: 'posted', channel: r.channel, ts: r.ts, text: r.text ?? LATE_TEXT, where: '#daily-standup', at: Date.now(), late: true })
    } else {
      await post('/api/undo', effect)
      apply({ type: 'posted', channel: effect.channel, ts: '', text: '', where: '', at: Date.now() })
    }
  } catch (err) {
    apply({ type: 'failed', error: (err as Error).message })
  }
}
const poll = async (): Promise<void> => {
  try {
    const r = await (await fetch(`${API}/api/state`)).json()
    if (r.paired !== true) apply({ type: 'unpaired', pairCode: r.pairCode, connectUrl: r.connectUrl })
    else apply({ type: 'feed', team: r.team, mention: r.mention ?? null, drafts: r.drafts ?? [] })
  } catch {
    // server offline: keep the last screen
  }
}

await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
  containerTotalNum: 1,
  textObject: [new TextContainerProperty({ xPosition: 0, yPosition: 0, width: 576, height: 288, borderWidth: 0, borderColor: 5, paddingLength: 8, containerID: 1, containerName: 'lens', content: render(state), isEventCapture: 1 })],
}))
last = render(state)

bridge.onEvenHubEvent(event => {
  // CLICK_EVENT is 0 and the host drops a zero eventType, so a bare event is a tap
  const raw = event.sysEvent?.eventType ?? event.textEvent?.eventType
  const t = raw ?? (event.sysEvent != null || event.textEvent != null ? OsEventTypeList.CLICK_EVENT : undefined)
  if (t === OsEventTypeList.CLICK_EVENT) apply({ type: 'tap' })
  else if (t === OsEventTypeList.DOUBLE_CLICK_EVENT) apply({ type: 'double' })
  else if (t === OsEventTypeList.SCROLL_TOP_EVENT || t === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
    const now = Date.now()
    if (now - lastSwipe < SWIPE_GATE_MS) return
    lastSwipe = now
    apply({ type: 'swipe', dir: t === OsEventTypeList.SCROLL_TOP_EVENT ? 'up' : 'down' })
  }
})

void poll()
setInterval(() => void poll(), POLL_MS)
setInterval(() => { apply({ type: 'tick', now: Date.now() }) }, 500)
