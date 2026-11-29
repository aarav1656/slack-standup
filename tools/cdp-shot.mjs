// usage: node cdp-shot.mjs <port> <urlSubstring> <out.png>
import { writeFileSync } from 'node:fs'
const [port, sub, out] = process.argv.slice(2)
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
const page = targets.find(t => t.type === 'page' && (t.url||'').includes(sub) && t.webSocketDebuggerUrl)
if (!page) throw new Error('no page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise(r => ws.addEventListener('open', r))
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id === 1) { writeFileSync(out, Buffer.from(m.result.data, 'base64')); process.exit(0) } })
ws.send(JSON.stringify({ id: 1, method: 'Page.captureScreenshot', params: { format: 'png' } }))
