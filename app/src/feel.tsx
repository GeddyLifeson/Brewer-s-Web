import { useEffect, useRef, useState } from 'react'

// ---- quiet sounds, made here rather than downloaded ----
let audio: AudioContext | null = null
let noise: AudioBuffer | null = null
export type Sound = 'pick' | 'drop' | 'add' | 'cut' | 'tap' | 'combo'
export const soundOn = () => localStorage.getItem('sound') !== 'off'
export function sound(s: Sound) {
  if (!soundOn()) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    const t = audio.currentTime
    if (s === 'combo') {
      // Three soft notes, each one joining the last.
      ;[523.25, 659.25, 783.99].forEach((f, k) => {
        const [o, g] = [audio!.createOscillator(), audio!.createGain()]
        o.type = 'sine'
        o.frequency.value = f
        g.gain.setValueAtTime(0, t + k * 0.09)
        g.gain.linearRampToValueAtTime(0.05, t + k * 0.09 + 0.02)
        g.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.09 + 0.7)
        o.connect(g).connect(audio!.destination)
        o.start(t + k * 0.09)
        o.stop(t + k * 0.09 + 0.75)
      })
      return
    }
    // A card is a short brush of noise; its pitch and length say what happened.
    if (!noise) {
      noise = audio.createBuffer(1, audio.sampleRate * 0.2, audio.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    const [from, to, long, loud] = { pick: [1800, 3200, 0.05, 0.035], drop: [1400, 500, 0.07, 0.06], add: [1100, 2600, 0.09, 0.06], cut: [2200, 600, 0.12, 0.05], tap: [2600, 2200, 0.025, 0.025] }[s]
    const [n, f, g] = [audio.createBufferSource(), audio.createBiquadFilter(), audio.createGain()]
    n.buffer = noise
    f.type = 'bandpass'
    f.Q.value = 1.1
    f.frequency.setValueAtTime(from, t)
    f.frequency.exponentialRampToValueAtTime(to, t + long)
    g.gain.setValueAtTime(loud, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + long)
    n.connect(f).connect(g).connect(audio.destination)
    n.start(t)
    n.stop(t + long)
  } catch {
    // No sound on this device is fine.
  }
}
export const buzz = (ms = 8) => void navigator.vibrate?.(ms)

// ---- cards that visibly go somewhere ----
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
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
