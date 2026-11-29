// usage: node cdp.mjs <port> <urlSub> shot <out.png> | click <x> <y> | type <text> | key <Key> | eval <js>
import { writeFileSync } from 'node:fs'
const [port, sub, cmd, ...args] = process.argv.slice(2)
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
const page = targets.find(t => t.type === 'page' && (t.url||'').includes(sub) && t.webSocketDebuggerUrl)
if (!page) throw new Error('no page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise(r => ws.addEventListener('open', r))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
if (cmd === 'shot') { const m = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(args[0], Buffer.from(m.result.data, 'base64')) }
else if (cmd === 'click') { const [x, y] = args.map(Number); for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }) }
else if (cmd === 'type') { await send('Input.insertText', { text: args.join(' ') }) }
else if (cmd === 'key') { const k = args[0]; const code = { Enter: 13, Tab: 9, Backspace: 8 }[k]; await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, windowsVirtualKeyCode: code, text: k === 'Enter' ? '\r' : undefined }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: code }) }
else if (cmd === 'eval') { const m = await send('Runtime.evaluate', { expression: args.join(' '), returnByValue: true, awaitPromise: true }); console.log(JSON.stringify(m.result?.result?.value)) }
else if (cmd === 'size') { const m = await send('Runtime.evaluate', { expression: 'innerWidth+"x"+innerHeight', returnByValue: true }); console.log(m.result.result.value) }
else if (cmd === 'front') { await send('Page.bringToFront') }
else if (cmd === 'selectall') { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', modifiers: 4, windowsVirtualKeyCode: 65, commands: ['selectAll'] }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', modifiers: 4, windowsVirtualKeyCode: 65 }) }
process.exit(0)
