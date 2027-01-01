import { useEffect, useRef, useState } from 'react'

// ---- quiet sounds: short phrases by a real flute, strings, brass, vibraphone and bongos (see sounds/score.py) ----
export type Sound = 'pick' | 'drop' | 'add' | 'cut' | 'tap' | 'tab' | 'on' | 'off' | 'open' | 'close' | 'combo' | 'ready' | 'start' | 'oops'
const files = import.meta.glob<string>('./sounds/*.mp3', { eager: true, query: '?url&no-inline', import: 'default' })
const takes: Partial<Record<Sound, AudioBuffer[]>> = {}
let audio: AudioContext | null = null
let roof: AudioNode
let asked: Promise<unknown> | null = null
let last = 0
const turn: Partial<Record<Sound, number>> = {}
const playing = new Map<Sound, GainNode>()
export const soundOn = () => localStorage.getItem('sound') !== 'off'

/** Fetches and unpacks the recordings, once, when nothing else is waiting. */
export function band() {
  if (!soundOn()) return asked
  const desk = new OfflineAudioContext(2, 1, 44100)
  return (asked ??= Promise.all(
    Object.entries(files).map(async ([path, url]) => {
      const [, name, take] = path.match(/(\w+?)(\d)\.mp3$/)!
      const b = await desk.decodeAudioData(await (await fetch(url)).arrayBuffer())
      ;(takes[name as Sound] ??= [])[+take - 1] = b
    }),
  ).catch(() => (asked = null)))
}
/** Packing adds a breath of silence at the front; skipping it keeps a tap under the finger. */
const start = (b: AudioBuffer) => {
  const d = b.getChannelData(0)
  let i = 0
  while (i < d.length && Math.abs(d[i]) < 0.004) i++
  return Math.max(0, i / b.sampleRate - 0.003)
}
export function sound(s: Sound, late = false) {
  last = performance.now()
  if (!soundOn()) return
  const all = takes[s]?.filter(Boolean)
  if (!all?.length) {
    // The opening may wait for its recording; an answer to a tap may not.
    const t = performance.now()
    if (!late) void band()?.then(() => (s === 'start' || performance.now() - t < 200) && sound(s, true))
    return
  }
  try {
    if (!audio) {
      audio = new AudioContext({ latencyHint: 'interactive' })
      // Nothing may ever jump out of the speakers, however fast someone taps.
      roof = audio.createDynamicsCompressor()
      roof.connect(audio.destination)
    }
    if (audio.state === 'suspended') void audio.resume()
    const t = audio.currentTime
    // The same phrase twice in a row lets go of the first one instead of piling up.
    playing.get(s)?.gain.setTargetAtTime(0, t, 0.03)
    const k = (turn[s] = ((turn[s] ?? -1) + 1) % all.length)
    const [n, g] = [audio.createBufferSource(), audio.createGain()]
    n.buffer = all[k]
    g.gain.value = 0.8
    n.connect(g).connect(roof)
    n.start(t, start(all[k]))
    playing.set(s, g)
    n.onended = () => playing.get(s) === g && playing.delete(s)
  } catch {
    // No sound on this device is fine.
  }
}

/** A starburst where you pressed. */
export function spark(x: number, y: number) {
  if (calm()) return
  const e = document.createElement('div')
  e.className = 'spark'
  e.style.translate = `${x}px ${y}px`
  e.innerHTML = '<svg viewBox="-50 -50 100 100">' + [0, 1, 2, 3, 4, 5, 6, 7].map(k => `<g transform="rotate(${k * 45})"><path pathLength="1" d="M0-14V${k % 2 ? -32 : -44}"/><circle cy="${k % 2 ? -34 : -46}" r="${k % 2 ? 2 : 3}"/></g>`).join('') + '</svg>'
  // A sheet sits above the whole page, so the spark has to live inside it.
  ;(document.querySelector('dialog[open]:last-of-type') ?? document.body).append(e)
  setTimeout(() => e.remove(), 520)
}

/** Every button answers: a spark and a small sound, unless what it did already made one. */
export function liven() {
  addEventListener('pointerdown', () => void band(), { once: true, capture: true })
  addEventListener('click', (e: MouseEvent) => {
    const b = (e.target as Element).closest?.('button, a.button, .site nav a, summary, [role=menuitem]')
    if (!b || b.matches(':disabled, .card')) return
    const r = b.getBoundingClientRect()
    if (!b.matches('.strip, .link')) spark(e.detail ? e.clientX : r.x + r.width / 2, e.detail ? e.clientY : r.y + r.height / 2)
    const pressed = b.getAttribute('aria-pressed')
    const kind: Sound = b.closest('.tabs, .bar, .site nav') ? 'tab' : pressed === 'true' ? 'off' : pressed === 'false' ? 'on' : 'tap'
    const t = performance.now()
    setTimeout(() => last < t - 30 && sound(kind), 24)
  }, true)
}
export const buzz = (ms = 8) => void navigator.vibrate?.(ms)

// ---- cards that visibly go somewhere ----
export const calm = () => document.documentElement.dataset.still !== undefined || matchMedia('(prefers-reduced-motion: reduce)').matches
let hand = { x: innerWidth / 2, y: innerHeight / 2 }
addEventListener('pointerdown', (e: PointerEvent) => (hand = { x: e.clientX, y: e.clientY }), true)
addEventListener('pointerup', (e: PointerEvent) => (hand = { x: e.clientX, y: e.clientY }), true)
export const handAt = () => hand
export function fly(src: string, from: { x: number; y: number }, to: { x: number; y: number }, gone = false) {
  if (calm()) return
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = src
  img.className = 'flying'
  document.body.append(img)
  const at = (p: { x: number; y: number }, s: number) => `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${s})`
  const up = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 40 }
  img.animate(gone ? [{ transform: at(from, 0.8), opacity: 1 }, { transform: at({ x: from.x, y: from.y + 90 }, 0.5), opacity: 0 }] : [{ transform: at(from, 0.9) }, { transform: at(up, 0.8), offset: 0.45 }, { transform: at(to, 0.25) }], { duration: gone ? 260 : 380, easing: 'cubic-bezier(.3,.1,.2,1)' }).onfinish = () => img.remove()
}

/** A number that shows what just changed. */
export function Pulse({ v, show, good }: { v: number; show?: (v: number) => string; good?: 'up' | 'down' }) {
  const was = useRef(v)
  const [by, setBy] = useState<{ d: number; n: number } | null>(null)
  useEffect(() => {
    const d = v - was.current
    was.current = v
    if (Math.abs(d) < 0.005) return
    setBy(b => ({ d, n: (b?.n ?? 0) + 1 }))
    const k = setTimeout(() => setBy(null), 1700)
    return () => clearTimeout(k)
  }, [v])
  const text = show ?? String
  return (
    <span className="pulse">
      {text(v)}
      {by && <i key={by.n} data-good={good && (by.d > 0) === (good === 'up') ? '' : undefined}>{by.d > 0 ? '+' : '−'}{text(Math.abs(by.d))}</i>}
    </span>
  )
}
