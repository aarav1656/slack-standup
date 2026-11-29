// Records the glasses framebuffer at 30 fps while firing touchpad actions on a schedule.
// usage: node rec.mjs <outdir> <seconds> <action@second,...> [baseUrl]
import { mkdirSync, writeFileSync } from 'node:fs'

const [outdir, secondsRaw, planRaw = '', base = 'http://localhost:9898'] = process.argv.slice(2)
const seconds = Number(secondsRaw)
mkdirSync(outdir, { recursive: true })

const plan = planRaw
  .split(',')
  .filter(Boolean)
  .map((p) => {
    const [action, at] = p.split('@')
    return { action, at: Number(at) }
  })

const tap = async (action) => {
  await fetch(`${base}/api/input`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action }),
  }).catch(() => {})
}

const t0 = Date.now()
let frame = 0
let next = 0
const pending = [...plan].sort((a, b) => a.at - b.at)
const times = []

while ((Date.now() - t0) / 1000 < seconds) {
  const elapsed = (Date.now() - t0) / 1000
  while (pending.length > 0 && pending[0].at <= elapsed) {
    const { action } = pending.shift()
    await tap(action)
    times.push({ action, at: elapsed })
  }
  const target = t0 + next * (1000 / 30)
  const wait = target - Date.now()
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  try {
    const res = await fetch(`${base}/api/screenshot/glasses`)
    const buf = Buffer.from(await res.arrayBuffer())
    writeFileSync(`${outdir}/f${String(frame).padStart(5, '0')}.png`, buf)
    frame++
  } catch {
    // a missed frame is fine, the sequence stays in order
  }
  next++
}

writeFileSync(`${outdir}/actions.json`, JSON.stringify({ seconds, frames: frame, times }, null, 1))
console.log(`${outdir}: ${frame} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s, ${times.length} actions`)
