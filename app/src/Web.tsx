import { useEffect, useMemo, useRef, useState } from 'react'
import { plainGain } from './Combos'
import { lift, peek, web } from './drag'
import { card, need, picture, useStatus } from './engine'
import { calm, sound } from './feel'
import { apart, build, kindOf, type Kind, type Node, type Spot, type Thread } from './layout'
import { openMenu } from './menu'
import { Name, Names, Sheet, WhyLine } from './pieces'
import { change, has, newTag, useStore } from './store'
import type { Analysis, Area, Combo, Deck } from './types'

const KINDS: [Kind, string][] = [['combo', 'Combos'], ['synergy', 'Synergy'], ['multiplier', 'Multipliers'], ['clash', 'Clashes']]
const HUES = [150, 250, 305, 30, 90]

/** Where everything was, so coming back to the web does not shuffle it. */
const remembered = new Map<string, Map<string, Spot>>()
type View = { hand?: boolean; x: number; y: number; k: number }
const viewOf = (id: string): View => JSON.parse(localStorage.getItem('view:' + id) ?? '{"x":0,"y":0,"k":0}')

type Props = {
  deck: Deck; a: Analysis; away: boolean; setAway: (v: boolean) => void; open: (i: number) => void
  full: boolean; setFull: (v: boolean) => void; find: () => void; fresh: Combo | null; swap: (card: number, out: number) => void
}
type Hold =
  | { do: 'pan' }
  | { do: 'box'; x0: number; y0: number; x1: number; y1: number }
  | { do: 'size'; area: Area }
  | { do: 'move'; lead: Node | null; area: Area | null; ax: number; ay: number; group: [Node, number, number][]; along: [Node, number, number, number][]; partners: Set<Node>; into?: Node; started: boolean }

const SPIN = 2400 // how long the electrons travel after a change
export function Web({ deck, a, away, setAway, open, full, setFull, find, fresh, swap }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const live = useRef(new Map<string, Spot>())
  const view = useRef(viewOf(deck.id))
  const [off, setOff] = useState<Set<Kind>>(new Set())
  const [key, setKey] = useState<string | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [combo, setCombo] = useState<number | null>(null)
  const [several, setSeveral] = useState<Set<number>>(new Set())
  const [selecting, setSelecting] = useState(false)
  const [tools, setTools] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const combosReady = useStatus().combos
  const { light } = useStore()
  const pictures = useRef(new Map<number, HTMLImageElement | null>())

  const combos = useMemo(() => a.combos.filter(c => c.needs.length === 0 && (away ? c.missing.length <= 1 : c.missing.length === 0)), [a, away])
  const ghosts = useMemo(() => (away ? [...new Set(combos.slice(0, 40).flatMap(c => c.missing))].slice(0, 24) : []), [combos, away])
  // Over a hundred, the likeliest cuts glow.
  const weak = useMemo(() => new Set(a.size > 100 ? a.cuts.slice(0, a.size - 100 + 3).map(c => c.card) : []), [a])

  const { nodes, at, threads } = useMemo(() => {
    const box = canvas.current
    const wide = box?.clientHeight ? Math.min(2.2, Math.max(0.45, box.clientWidth / box.clientHeight)) : innerWidth > innerHeight ? 1.2 : 0.7
    const made = build(a, deck, combos, ghosts, remembered.get(deck.id) ?? new Map(), wide)
    remembered.set(deck.id, new Map(made.nodes.map(p => [p.key, { x: p.hx, y: p.hy }])))
    const first = live.current.size === 0
    for (const p of made.nodes) {
      // Everything glides from where it was last seen. A new web opens from its centre.
      const was = live.current.get(p.key) ?? (first && !calm() ? { x: p.x * 0.2, y: p.y * 0.2 } : { x: p.x, y: p.y })
      p.x = was.x
      p.y = was.y
    }
    return made
  }, [a, combos, ghosts, deck.tags, deck.spots])

  const lines = useMemo(() => threads.filter(t => (!off.has(t.kind) || t.key.startsWith('tag:')) && (!key || t.key === key)), [threads, off, key])
  const near = useMemo(() => {
    const c = combos.find(c => c.i === combo)
    if (c) return new Set([...c.cards, ...c.fills].map(i => at.get(String(i))!))
    if (picked !== null) {
      const me = at.get(String(picked))
      if (me === undefined) return null
      const all = new Set([me])
      for (const l of a.links) {
        if ((l.a !== picked && l.b !== picked) || off.has(kindOf(l)) || (key && l.key !== key)) continue
        const n = at.get(String(l.a === picked ? l.b : l.a))
        if (n !== undefined) all.add(n)
      }
      for (const l of lines) {
        if (l.a === me) all.add(l.b)
        if (l.b === me) all.add(l.a)
      }
      return all
    }
    return key ? new Set(lines.flatMap(l => [l.a, l.b])) : null
  }, [combo, picked, key, lines, at, a, combos])

  // ---- motion: everything eases to its place, and makes way for what is being moved ----
  const hold = useRef<Hold | null>(null)
  const glide = useRef({ vx: 0, vy: 0 })
  const aim = useRef<View | null>(null)
  const spin = useRef(performance.now())
  const flash = useRef<{ c: number; t: number } | null>(null)
  const frame = useRef(0)
  const areas = useRef(deck.areas)
  areas.current = hold.current ? areas.current : deck.areas
  const step = useRef(() => {})
  step.current = () => {
    frame.current = 0
    const h = hold.current?.do === 'move' ? hold.current : null
    let busy = h !== null
    const carried = new Set(h?.started ? h.group.map(g => g[0]) : [])
    // Cards of a combo that has just come together lean in for a moment.
    const joined = flash.current && combos.find(c => c.i === flash.current!.c)
    const together = new Set(joined ? [...joined.cards, ...joined.fills].map(i => nodes[at.get(String(i)) ?? -1]).filter(p => !!p) : [])
    const mid = { x: [...together].reduce((n, p) => n + p.hx, 0) / (together.size || 1), y: [...together].reduce((n, p) => n + p.hy, 0) / (together.size || 1) }
    const lean = flash.current ? 0.4 * Math.sin(Math.min(1, (performance.now() - flash.current.t) / 2600) * Math.PI) : 0
    for (const p of nodes) {
      let [tx, ty] = [p.hx, p.hy]
      if (together.has(p)) (tx += (mid.x - tx) * lean), (ty += (mid.y - ty) * lean)
      if (h?.started && !carried.has(p)) {
        for (const q of carried) {
          const ox = (p.w + q.w) / 2 + 12 - Math.abs(tx - q.x)
          const oy = (p.h + q.h) / 2 + 12 - Math.abs(ty - q.y)
          if (ox > 0 && oy > 0 && !(p.own && !q.hub)) ox < oy ? (tx += tx < q.x ? -ox : ox) : (ty += ty < q.y ? -oy : oy)
        }
        if (h.lead && h.partners.has(p)) {
          tx += Math.max(-14, Math.min(14, (h.lead.x - tx) * 0.05))
          ty += Math.max(-14, Math.min(14, (h.lead.y - ty) * 0.05))
        }
      }
      const [dx, dy] = [tx - p.x, ty - p.y]
      if (carried.has(p) || Math.abs(dx) + Math.abs(dy) < 0.15 || calm()) [p.x, p.y] = [tx, ty]
      else {
        p.x += dx * 0.18
        p.y += dy * 0.18
        busy = true
      }
      live.current.set(p.key, { x: p.x, y: p.y })
    }
    const [g, v] = [glide.current, view.current]
    if (Math.abs(g.vx) + Math.abs(g.vy) > 0.25) {
      v.x += g.vx / v.k
      v.y += g.vy / v.k
      g.vx *= 0.93
      g.vy *= 0.93
      busy = true
    }
    const t = aim.current
    if (t) {
      const e = calm() ? 1 : 0.16
      v.k *= (t.k / v.k) ** e
      v.x += (t.x - v.x) * e
      v.y += (t.y - v.y) * e
      if (Math.abs(t.x - v.x) + Math.abs(t.y - v.y) < 0.5 && Math.abs(t.k / v.k - 1) < 0.004) aim.current = null
      busy = true
    }
    if (flash.current) {
      if (performance.now() - flash.current.t > 2600) flash.current = null
      busy = true
    }
    draw.current()
    if (performance.now() - spin.current < SPIN && !calm()) busy = true
    if (busy) wake()
    else localStorage.setItem('view:' + deck.id, JSON.stringify(v))
  }
  const wake = () => void (frame.current ||= requestAnimationFrame(() => step.current()))
  useEffect(() => () => (cancelAnimationFrame(frame.current), void peek(null)), [])
  useEffect(wake)

  const fitted = (): View => {
    const el = canvas.current!
    const [x0, x1] = [Math.min(...nodes.map(p => p.hx - p.w / 2), ...areas.current.map(r => r.x), -60), Math.max(...nodes.map(p => p.hx + p.w / 2), ...areas.current.map(r => r.x + r.w), 60)]
    const [y0, y1] = [Math.min(...nodes.map(p => p.hy - p.h / 2), ...areas.current.map(r => r.y), -60), Math.max(...nodes.map(p => p.hy + p.h / 2), ...areas.current.map(r => r.y + r.h), 60)]
    // Room for the buttons: above on a PC, below on a phone.
    const room = 50
    const k = Math.min(el.clientWidth / (x1 - x0 + 40), (el.clientHeight - room) / (y1 - y0 + 24), 2.4)
    return { k, x: -(x0 + x1) / 2, y: -(y0 + y1) / 2 + ((innerWidth < 1000 ? -1 : 1) * room) / 2 / k }
  }
  // Until somebody moves the view by hand, it keeps the whole web in sight.
  const follow = useRef(() => {})
  follow.current = () => {
    if (view.current.hand || !canvas.current?.clientWidth || hold.current) return
    aim.current = fitted()
    wake()
  }
  const fit = () => ((view.current.hand = false), (aim.current = fitted()), wake())
  useEffect(() => follow.current(), [nodes])

  // ---- drawing ----
  const draw = useRef(() => {})
  draw.current = () => {
    const el = canvas.current
    if (!el || !el.clientWidth) return
    const ratio = Math.min(devicePixelRatio || 1, 3)
    const [w, h] = [el.clientWidth, el.clientHeight]
    if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
      el.width = Math.round(w * ratio)
      el.height = Math.round(h * ratio)
    }
    const v = view.current
    if (!v.k) Object.assign(v, fitted())
    const g = el.getContext('2d')!
    const css = getComputedStyle(el)
    const color = (n: string) => css.getPropertyValue(n).trim()
    const ink: Record<Kind, string> = { combo: color('--combo'), synergy: color('--thread'), multiplier: color('--multiplier'), clash: color('--clash') }
    const now = hold.current
    const box = (x: number, y: number, w: number, h: number, r: number) => (g.beginPath(), g.roundRect(x, y, w, h, r))
    g.setTransform(ratio, 0, 0, ratio, 0, 0)
    g.clearRect(0, 0, w, h)
    g.translate(w / 2, h / 2)
    g.scale(v.k, v.k)
    g.translate(v.x, v.y)
    const dark = css.colorScheme === 'dark' || (css.colorScheme.includes('light dark') && matchMedia('(prefers-color-scheme: dark)').matches)
    for (const r of areas.current) {
      g.fillStyle = `oklch(${dark ? 0.55 : 0.72} 0.11 ${HUES[r.hue]} / ${dark ? 0.24 : 0.26})`
      g.strokeStyle = `oklch(${dark ? 0.72 : 0.52} 0.12 ${HUES[r.hue]} / 0.85)`
      g.lineWidth = 1.5
      box(r.x, r.y, r.w, r.h, 12)
      g.fill()
      g.stroke()
      g.fillStyle = color('--ink')
      g.font = '400 15px Righteous, sans-serif'
      g.textAlign = 'left'
      g.fillText(r.name, r.x + 12, r.y + 21, r.w - 24)
      g.beginPath()
      g.moveTo(r.x + r.w - 5, r.y + r.h - 15)
      g.lineTo(r.x + r.w - 15, r.y + r.h - 5)
      g.stroke()
    }
    // The commander is the nucleus: three orbits turn around it, wherever it is.
    const sun = nodes.find(p => p.boss)
    if (sun) {
      const reach = Math.max(240, ...nodes.map(p => Math.hypot(p.x - sun.x, p.y - sun.y))) * 0.98
      g.strokeStyle = color('--accent')
      g.fillStyle = color('--accent')
      g.globalAlpha = 0.1
      g.beginPath()
      g.arc(sun.x, sun.y, Math.max(sun.w, sun.h) * 0.95, 0, 7)
      g.fill()
      g.globalAlpha = 0.3
      g.lineWidth = 1.4
      for (const turn of [-0.42, 0.42, Math.PI / 2]) {
        g.beginPath()
        g.ellipse(sun.x, sun.y, reach, reach * 0.36, turn, 0, 7)
        g.stroke()
        // One electron to a ring. It goes round once after every change and glides to a stop.
        const q = calm() ? 1 : Math.min(1, (performance.now() - spin.current) / SPIN)
        const a = (1 - (1 - q) ** 3) * Math.PI * 2 * (turn < 0 ? -1 : 1)
        const [ex, ey] = [Math.cos(a) * reach, Math.sin(a) * reach * 0.36]
        g.beginPath()
        g.arc(sun.x + ex * Math.cos(turn) - ey * Math.sin(turn), sun.y + ex * Math.sin(turn) + ey * Math.cos(turn), 7, 0, 7)
        g.fill()
      }
      g.globalAlpha = 1
    }
    const glow = flash.current ? { c: flash.current.c, s: Math.sin(Math.min(1, (performance.now() - flash.current.t) / 2600) * Math.PI) } : null
    const chosen = combo ?? glow?.c ?? null
    const me = picked === null ? -1 : (at.get(String(picked)) ?? -1)
    const mine = new Set(me < 0 ? [] : lines.filter(l => l.a === me || l.b === me).map(l => l.key))
    const touches = (l: Thread) => (chosen !== null ? l.c === chosen : me < 0 || l.a === me || l.b === me || (nodes[l.b].hub && mine.has(l.key) && !!near?.has(l.a)))
    const some = picked !== null || combo !== null
    for (const pass of [false, true])
      for (const kind of ['synergy', 'multiplier', 'clash', 'combo'] as Kind[]) {
        g.strokeStyle = ink[kind]
        g.setLineDash(kind === 'clash' ? [7, 5] : [])
        for (const l of lines) {
          if (l.kind !== kind || touches(l) !== pass) continue
          g.globalAlpha = some ? (pass ? 0.95 : 0.06) : kind === 'synergy' ? 0.16 + Math.min(l.s, 1) * 0.3 : kind === 'combo' ? 0.75 : 0.5
          g.lineWidth = (kind === 'combo' ? 2.6 : kind === 'synergy' ? 1 : 1.6) * (some && pass ? 1.3 : 1) + (glow && pass ? glow.s * 6 : 0)
          const [p, q] = [nodes[l.a], nodes[l.b]]
          g.beginPath()
          g.moveTo(p.x, p.y)
          // A slight bow keeps threads that share an end apart, like a real web.
          g.quadraticCurveTo((p.x + q.x) / 2 + (p.y - q.y) * 0.08, (p.y + q.y) / 2 + (q.x - p.x) * 0.08, q.x, q.y)
          g.stroke()
        }
      }
    g.setLineDash([])
    const held = new Set(now?.do === 'move' && now.started ? now.group.map(x => x[0]) : [])
    const order = nodes.map((p, k) => ({ p, far: near !== null && !near.has(k) && !held.has(p), z: held.has(p) ? 2 : near?.has(k) ? 1 : 0 })).sort((x, y) => x.z - y.z)
    for (const { p, far } of order) {
      if (p.hub) {
        if (off.has('synergy') && !p.own) continue
        const on = key === p.key
        g.globalAlpha = far ? 0.35 : 1
        g.fillStyle = color(on ? '--accent' : p.own ? '--strip' : '--ground')
        g.strokeStyle = color(on || p.own ? '--accent' : '--thread')
        g.lineWidth = now?.do === 'move' && now.into === p ? 5 : p.own ? 2 : 1.2
        box(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, 14)
        g.fill()
        g.stroke()
        g.fillStyle = color(on ? '--on-accent' : '--ink')
        g.font = '400 14px Righteous, sans-serif'
        g.textAlign = 'center'
        g.fillText(`${p.say}  ${p.count}`, p.x, p.y + 5, p.w - 12)
        continue
      }
      // Cards out of focus shrink behind their threads; pictures are never dimmed or tinted.
      g.globalAlpha = 1
      if (far) {
        g.fillStyle = color('--strip')
        g.strokeStyle = color('--edge')
        g.lineWidth = 1
        box(p.x - 9, p.y - 12, 18, 24, 3)
        g.fill()
        g.stroke()
        continue
      }
      const s = p.i === picked || held.has(p) ? 1.12 : 1
      const [cw, ch] = [p.w * s, p.h * s]
      const [x, y] = [p.x - cw / 2, p.y - ch / 2]
      const ring = (c: string, wide: number, out: number, dash: number[] = []) => {
        g.strokeStyle = c
        g.lineWidth = wide
        g.setLineDash(dash)
        box(x - out, y - out, cw + out * 2, ch + out * 2, 3 + out)
        g.stroke()
        g.setLineDash([])
      }
      if (weak.has(p.i)) {
        g.globalAlpha = 0.35
        ring(ink.clash, 9, 5)
        g.globalAlpha = 1
        ring(ink.clash, 1.5, 2.5)
      }
      if (several.has(p.i)) ring(ink.multiplier, 3, 4)
      else if (p.ghost) ring(ink.combo, 2.5, 4, [5, 4])
      else if (p.boss || p.i === picked) ring(color('--accent'), 2.5, 4)
      if (held.has(p)) {
        g.save()
        g.shadowColor = '#0008'
        g.shadowBlur = 22 * ratio
        g.shadowOffsetY = 9 * ratio
        g.fillStyle = '#000'
        box(x + 1, y + 1, cw - 2, ch - 2, 3)
        g.fill()
        g.restore()
      }
      const img = pictures.current.get(p.i)
      if (img?.complete && img.naturalWidth) g.drawImage(img, x, y, cw, ch)
      else {
        g.fillStyle = color('--strip')
        box(x, y, cw, ch, 3)
        g.fill()
        g.fillStyle = color('--ink')
        const size = p.w / 6.2
        g.font = `${size}px Commissioner Variable, sans-serif`
        g.textAlign = 'center'
        const rows: string[] = ['']
        for (const word of (card(p.i)?.n.split(' // ')[0] ?? '').split(' ')) {
          const last = rows[rows.length - 1]
          if (last && g.measureText(last + ' ' + word).width > cw - 6) rows.push(word)
          else rows[rows.length - 1] = last ? last + ' ' + word : word
        }
        rows.slice(0, 5).forEach((r, k) => g.fillText(r, p.x, p.y + (k - (Math.min(rows.length, 5) - 1) / 2) * size * 1.15 + size / 3, cw - 4))
      }
      // A lock sits under its card, never on the picture.
      if (deck.locks.includes(p.key)) {
        g.fillStyle = color('--accent')
        box(p.x - 7, y + ch + 3, 14, 4, 2)
        g.fill()
      }
    }
    g.globalAlpha = 1
    if (now?.do === 'box') {
      g.strokeStyle = ink.multiplier
      g.lineWidth = 1.5 / v.k
      g.setLineDash([6 / v.k, 4 / v.k])
      g.strokeRect(now.x0, now.y0, now.x1 - now.x0, now.y1 - now.y0)
      g.setLineDash([])
    }
  }

  useEffect(() => {
    let on = true
    need(nodes.filter(p => !p.hub).map(p => p.i)).then(list => {
      if (!on) return
      for (const c of list) {
        if (pictures.current.has(c.i)) continue
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.src = picture(c, 'small')
        pictures.current.set(c.i, img)
        img.onload = wake
        // Without a picture a card stays words until the next visit.
        img.onerror = () => pictures.current.set(c.i, null)
      }
      wake()
    })
    return () => void (on = false)
  }, [nodes])
  useEffect(() => {
    const o = new ResizeObserver(() => (draw.current(), follow.current()))
    o.observe(canvas.current!)
    return () => o.disconnect()
  }, [])
  useEffect(() => void setTimeout(() => draw.current(), 50), [light])
  useEffect(() => {
    if (!fresh || !combos.some(c => c.i === fresh.i)) return
    flash.current = { c: fresh.i, t: performance.now() }
    wake()
  }, [fresh, combos])

  // Once something was done with the chosen cards, they are let go.
  useEffect(() => ((spin.current = performance.now()), wake()), [deck.cards])
  useEffect(() => (setSeveral(new Set()), setSelecting(false)), [deck.cards, deck.tags, deck.locks, deck.maybe])

  // ---- pan, pinch, wheel, tap, drag ----
  const fingers = useRef(new Map<number, Spot>())
  const moved = useRef(0)
  const pushed = useRef(0)
  const looking = useRef<number | undefined>(undefined)
  const wait = useRef(0)
  const spot = (x: number, y: number): Spot => {
    const el = canvas.current!.getBoundingClientRect()
    const v = view.current
    return { x: (x - el.left - el.width / 2) / v.k - v.x, y: (y - el.top - el.height / 2) / v.k - v.y }
  }
  const zoom = (by: number, x: number, y: number) => {
    const before = spot(x, y)
    const v = view.current
    v.hand = true
    v.k = Math.min(6, Math.max(0.12, v.k * by))
    const after = spot(x, y)
    v.x += after.x - before.x
    v.y += after.y - before.y
    aim.current = null
    wake()
  }
  useEffect(() => {
    const el = canvas.current!
    const wheel = (e: WheelEvent) => (e.preventDefault(), peek(null), zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX, e.clientY))
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  const hit = (x: number, y: number) => {
    const p = spot(x, y)
    const reach = Math.max(1, 0.5 / view.current.k)
    return nodes.filter(q => Math.abs(q.x - p.x) < (q.w / 2) * reach && Math.abs(q.y - p.y) < (q.h / 2) * (q.hub ? reach * 1.3 : reach) && !(q.hub && !q.own && off.has('synergy')))
      .sort((m, n) => Math.hypot(m.x - p.x, m.y - p.y) - Math.hypot(n.x - p.x, n.y - p.y))[0]
  }
  const areaAt = (x: number, y: number) => {
    const p = spot(x, y)
    const r = [...areas.current].reverse().find(r => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h)
    if (!r) return null
    if (p.x > r.x + r.w - 26 && p.y > r.y + r.h - 26) return { r, part: 'corner' as const }
    return p.y < r.y + 32 ? { r, part: 'name' as const } : null
  }

  /** After a move, everything stays exactly where the player sees it. */
  const settleIn = (extra: Partial<Deck> = {}, more: Record<string, [number, number]> = {}) => {
    const spots: Record<string, [number, number]> = {}
    for (const p of nodes) if (!p.ghost) spots[p.key] = [Math.round(p.hx), Math.round(p.hy)]
    change(() => ({ ...extra, spots: { ...spots, ...more } }))
  }

  const down = (e: React.PointerEvent) => {
    if (e.button > 0) return
    peek(null)
    setTools(false)
    clearTimeout(wait.current)
    if (!fingers.current.size) moved.current = 0
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    e.currentTarget.setPointerCapture(e.pointerId)
    glide.current = { vx: 0, vy: 0 }
    aim.current = null
    if (fingers.current.size > 1) return letGo(false), void (hold.current = { do: 'pan' })
    const s = spot(e.clientX, e.clientY)
    const p = hit(e.clientX, e.clientY)
    const r = p ? null : areaAt(e.clientX, e.clientY)
    if (e.pointerType !== 'mouse' && p && !p.hub) {
      const [x, y] = [e.clientX, e.clientY]
      wait.current = setTimeout(() => {
        if (moved.current > 8) return
        moved.current = 99
        letGo(false)
        openMenu(several.has(p.i) ? [...several] : [p.i], x, y)
      }, 480) as unknown as number
    }
    if (!p && (e.shiftKey || selecting)) hold.current = { do: 'box', x0: s.x, y0: s.y, x1: s.x, y1: s.y }
    else if (r?.part === 'corner') hold.current = { do: 'size', area: r.r }
    else if (r) {
      const inside = nodes.filter(q => q.hx > r.r.x && q.hx < r.r.x + r.r.w && q.hy > r.r.y && q.hy < r.r.y + r.r.h)
      hold.current = { do: 'move', lead: null, area: r.r, ax: s.x, ay: s.y, group: inside.map(q => [q, q.hx, q.hy]), along: [], partners: new Set(), started: false }
    } else if (p && !p.ghost) {
      const k = nodes.indexOf(p)
      const mine = [...new Set(lines.filter(l => l.a === k || l.b === k).map(l => nodes[l.a === k ? l.b : l.a]))]
      const group = several.has(p.i) ? nodes.filter(q => several.has(q.i)) : [p]
      // A junction takes along the cards that hang on it, less so the more junctions share them.
      const along = p.hub ? mine.filter(q => !q.boss && !deck.locks.includes(q.key)).map((q): [Node, number, number, number] => {
        const n = nodes.indexOf(q)
        return [q, q.hx, q.hy, 1 / Math.max(1, lines.filter(l => l.a === n && nodes[l.b].hub).length)]
      }) : []
      hold.current = { do: 'move', lead: p, area: null, ax: s.x, ay: s.y, group: group.map(q => [q, q.hx, q.hy]), along, partners: new Set(group.length > 1 ? [] : mine), started: false }
    } else hold.current = { do: 'pan' }
  }

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const f = fingers.current
    const was = f.get(e.pointerId)
    if (!was) {
      if (e.pointerType !== 'mouse') return
      // Just looking: a whole card beside the one under the mouse.
      const p = hit(e.clientX, e.clientY)
      const r = p ? null : areaAt(e.clientX, e.clientY)
      e.currentTarget.style.cursor = p ? 'pointer' : r ? (r.part === 'corner' ? 'nwse-resize' : 'move') : selecting ? 'crosshair' : ''
      if (p?.i !== looking.current) {
        looking.current = p?.i
        p && !p.hub ? peek(p.i, e.clientX + 320 > canvas.current!.getBoundingClientRect().right ? e.clientX - 300 : e.clientX + 45, e.clientY, 420) : peek(null)
      }
      return
    }
    const now = { x: e.clientX, y: e.clientY }
    const v = view.current
    f.set(e.pointerId, now)
    if (f.size > 1) {
      const other = [...f].find(([id]) => id !== e.pointerId)![1]
      const d = (p: Spot) => Math.hypot(p.x - other.x, p.y - other.y)
      v.x += (now.x - was.x) / 2 / v.k
      v.y += (now.y - was.y) / 2 / v.k
      zoom(d(now) / (d(was) || 1), (now.x + other.x) / 2, (now.y + other.y) / 2)
      moved.current += 9
      return
    }
    moved.current += Math.hypot(now.x - was.x, now.y - was.y)
    const h = hold.current
    const s = spot(now.x, now.y)
    if (!h || moved.current < 6) return
    if (h.do === 'pan') {
      view.current.hand = true
      v.x += (now.x - was.x) / v.k
      v.y += (now.y - was.y) / v.k
      glide.current = { vx: (now.x - was.x) * 0.6 + glide.current.vx * 0.4, vy: (now.y - was.y) * 0.6 + glide.current.vy * 0.4 }
      pushed.current = performance.now()
      draw.current()
    } else if (h.do === 'box') {
      ;[h.x1, h.y1] = [s.x, s.y]
      draw.current()
    } else if (h.do === 'size') {
      areas.current = areas.current.map(r => (r.id === h.area.id ? { ...r, w: Math.max(90, s.x - r.x), h: Math.max(60, s.y - r.y) } : r))
      draw.current()
    } else {
      if (!h.started) {
        h.started = true
        clearTimeout(wait.current)
        sound('pick')
        if (h.lead && !h.lead.hub && has(deck, h.lead.i)) lift({ card: h.lead.i, also: h.group.map(g => g[0].i).filter(i => i >= 0 && i !== h.lead!.i) }, now.x, now.y, e.pointerId, null, true)
      }
      const [dx, dy] = [s.x - h.ax, s.y - h.ay]
      for (const [q, x, y] of h.group) [q.hx, q.hy] = [x + dx, y + dy]
      for (const [q, x, y, w] of h.along) [q.hx, q.hy] = [x + dx * w, y + dy * w]
      if (h.area) areas.current = areas.current.map(r => (r.id === h.area!.id ? { ...r, x: h.area!.x + dx, y: h.area!.y + dy } : r))
      h.into = h.lead && !h.lead.hub ? nodes.find(q => q.own && Math.abs(q.x - s.x) < q.w / 2 + 8 && Math.abs(q.y - s.y) < q.h / 2 + 12) : undefined
      wake()
    }
  }

  /** Puts down what was held: kept where it is, tagged, or back to its place. */
  const letGo = (keep: boolean) => {
    const h = hold.current
    hold.current = null
    clearTimeout(wait.current)
    if (!h) return
    if (h.do === 'box') {
      const [x0, x1, y0, y1] = [Math.min(h.x0, h.x1), Math.max(h.x0, h.x1), Math.min(h.y0, h.y1), Math.max(h.y0, h.y1)]
      if (keep) setSeveral(new Set(nodes.filter(p => !p.hub && !p.ghost && p.x > x0 - p.w / 3 && p.x < x1 + p.w / 3 && p.y > y0 - p.h / 3 && p.y < y1 + p.h / 3).map(p => p.i)))
      return wake()
    }
    if (h.do === 'size') return keep ? change(() => ({ areas: areas.current })) : void (areas.current = deck.areas)
    if (h.do !== 'move' || !h.started) return
    const home = () => [...h.group, ...h.along].forEach(([q, x, y]) => ([q.hx, q.hy] = [x, y]))
    if (!keep) return home(), (areas.current = deck.areas), wake()
    sound('drop')
    if (h.into) {
      const id = h.into.key.slice(4)
      const cards = h.group.map(g => g[0].i)
      home()
      wake()
      return change(d => ({ tags: d.tags.map(t => (t.id === id ? { ...t, cards: [...t.cards.filter(c => !cards.includes(c)), ...cards] } : t)) }))
    }
    // What was just placed wins; whatever is under it steps aside for good.
    const put = new Set(h.group.map(g => g[0]))
    const homes = nodes.map(p => ({ ...p, x: p.hx, y: p.hy, fixed: put.has(p) || deck.locks.includes(p.key) }))
    for (let k = 0; k < 150 && apart(homes); k++);
    homes.forEach((p, k) => ([nodes[k].hx, nodes[k].hy] = [p.x, p.y]))
    settleIn(h.area ? { areas: areas.current.map(r => ({ ...r, x: Math.round(r.x), y: Math.round(r.y) })) } : {})
    wake()
  }

  const up = (e: React.PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return
    const h = hold.current
    if (e.type === 'pointercancel') return letGo(false)
    if (moved.current >= 6) {
      if (performance.now() - pushed.current > 60) glide.current = { vx: 0, vy: 0 }
      // Dropped on another place, such as "Cut": that wins over moving.
      const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-drop], .places')
      letGo(!under || under === canvas.current)
      return wake()
    }
    const p = h?.do === 'move' ? h.lead : hit(e.clientX, e.clientY)
    const area = h?.do === 'move' ? h.area : null
    letGo(false)
    setCombo(null)
    if (area) return setEditing(area.id)
    if (p && !p.hub && (selecting || e.shiftKey)) return setSeveral(s => (s.has(p.i) ? new Set([...s].filter(i => i !== p.i)) : new Set([...s, p.i])))
    if (several.size) setSeveral(new Set())
    if (p?.hub) return setPicked(null), setKey(key === p.key ? null : p.key)
    if (p && p.i === picked) open(p.i)
    else if (p) (setPicked(p.i), sound('tap'))
    else (setPicked(null), setKey(null))
  }

  useEffect(() => {
    web.put = (c, x, y) => {
      const on = hit(x, y)
      if (on && !on.hub && !on.ghost && !on.boss && !has(deck, c)) return swap(c, on.i)
      const p = spot(x, y)
      live.current.set(String(c), p)
      const tag = on?.own ? on.key.slice(4) : null
      settleIn({
        ...(has(deck, c) ? {} : { cards: [...deck.cards, [c, 1] as [number, number]], liked: [...deck.liked.filter(l => l !== c), c], passed: deck.passed.filter(l => l !== c), maybe: deck.maybe.filter(l => l !== c) }),
        ...(tag ? { tags: deck.tags.map(t => (t.id === tag ? { ...t, cards: [...t.cards, c] } : t)) } : {}),
      }, tag ? {} : { [c]: [Math.round(p.x), Math.round(p.y)] })
    }
    web.where = c => {
      const p = nodes[at.get(String(c)) ?? -1]
      const el = canvas.current?.getBoundingClientRect()
      return p && el ? { x: (p.hx + view.current.x) * view.current.k + el.left + el.width / 2, y: (p.hy + view.current.y) * view.current.k + el.top + el.height / 2 } : null
    }
    web.show = c => {
      const p = nodes[at.get(String(c)) ?? -1]
      if (!p) return false
      aim.current = { x: -p.hx, y: -p.hy, k: Math.max(view.current.k, 2) }
      setCombo(null)
      setKey(null)
      setPicked(c)
      wake()
      return true
    }
    return () => void (delete web.put, delete web.where, delete web.show)
  })

  const tidy = () => {
    const keep = Object.fromEntries(deck.locks.filter(k => deck.spots[k]).map(k => [k, deck.spots[k]]))
    remembered.delete(deck.id)
    change(() => ({ spots: keep }))
    setTimeout(fit, 60)
  }
  const newArea = (cards: number[] = []) => {
    const inside = nodes.filter(p => cards.includes(p.i))
    // An empty one starts below everything, where there is room to fill it.
    const c = { x: 0, y: Math.max(0, ...nodes.map(p => p.hy + p.h / 2), ...deck.areas.map(r => r.y + r.h)) + 110 }
    const [x0, x1] = inside.length ? [Math.min(...inside.map(p => p.hx - p.w / 2)) - 14, Math.max(...inside.map(p => p.hx + p.w / 2)) + 14] : [c.x - 130, c.x + 130]
    const [y0, y1] = inside.length ? [Math.min(...inside.map(p => p.hy - p.h / 2)) - 38, Math.max(...inside.map(p => p.hy + p.h / 2)) + 14] : [c.y - 90, c.y + 90]
    const id = Math.random().toString(36).slice(2, 8)
    settleIn({ areas: [...deck.areas, { id, name: 'New area', x: x0, y: y0, w: x1 - x0, h: y1 - y0, hue: deck.areas.length % HUES.length }] })
    setSeveral(new Set())
    setSelecting(false)
    setEditing(id)
    setTimeout(fit, 80)
  }

  const cards = nodes.filter(p => !p.hub)
  const reasons = useMemo(() => {
    if (picked === null) return []
    const m = new Map<string, { kind: Kind; cards: Set<number> }>()
    for (const l of a.links) {
      if (l.a !== picked && l.b !== picked) continue
      const r = m.get(l.label) ?? { kind: kindOf(l), cards: new Set() }
      r.cards.add(l.a === picked ? l.b : l.a)
      m.set(l.label, r)
    }
    return [...m].sort((x, y) => y[1].cards.size - x[1].cards.size)
  }, [picked, a])
  const mine = picked !== null ? combos.filter(c => [...c.cards, ...c.fills, ...c.missing].includes(picked)) : combos
  const flip = (k: Kind) => setOff(o => (o.has(k) ? new Set([...o].filter(x => x !== k)) : new Set([...o, k])))
  const pairs = (k: Kind) => new Set(a.links.filter(l => kindOf(l) === k).map(l => Math.min(l.a, l.b) + ',' + Math.max(l.a, l.b))).size
  const keyName = key && (deck.tags.find(t => 'tag:' + t.id === key)?.name ?? a.plan.find(p => p.key === key)?.name ?? nodes.find(p => p.key === key)?.say ?? '')
  const area = deck.areas.find(r => r.id === editing)
  const setArea = (v: Partial<Area>) => change(d => ({ areas: d.areas.map(r => (r.id === editing ? { ...r, ...v } : r)) }))

  return (
    <div className="web">
      <div className="chips filters" role="group" aria-label="What the web shows">
        {KINDS.map(([k, name]) => <button key={k} className={'k-' + k} aria-pressed={!off.has(k)} onClick={() => flip(k)}><i aria-hidden="true" />{name} {k === 'combo' ? combos.length : pairs(k)}</button>)}
        <button aria-pressed={away} onClick={() => setAway(!away)}>One card away</button>
        <select aria-label="Show one theme" value={key ?? ''} onChange={e => setKey(e.target.value || null)}>
          <option value="">Every theme</option>
          {deck.tags.map(t => <option key={t.id} value={'tag:' + t.id}>{t.name}</option>)}
          {a.plan.slice(0, 14).map(p => <option key={p.key} value={p.key}>{p.name}</option>)}
        </select>
      </div>
      <canvas
        ref={canvas} tabIndex={0} data-drop="web" data-tour="web" aria-label={`Web of ${cards.length} cards, ${a.links.length} links and ${combos.length} combos. The card list and the combo list hold the same.`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => ((looking.current = undefined), void peek(null))}
        onDoubleClick={e => !hit(e.clientX, e.clientY) && !areaAt(e.clientX, e.clientY) && fit()}
        onContextMenu={e => {
          e.preventDefault()
          const p = hit(e.clientX, e.clientY)
          peek(null)
          if (p && !p.hub && matchMedia('(pointer: fine)').matches) openMenu(several.has(p.i) ? [...several] : [p.i], e.clientX, e.clientY)
        }}
        onKeyDown={e => {
          const k = cards.findIndex(p => p.i === picked)
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') setPicked(cards[(k + 1) % cards.length]?.i ?? null)
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') setPicked(cards[(k - 1 + cards.length) % cards.length]?.i ?? null)
          else if (e.key === 'Enter' && picked !== null) open(picked)
          else if (e.key === 'Escape') (setPicked(null), setKey(null), setSeveral(new Set()), setSelecting(false))
          else return
          e.preventDefault()
          e.stopPropagation()
        }}
      />
      <div className="web-tools">
        <button onClick={find}>Find</button>
        <button onClick={fit}>Fit</button>
        <button aria-expanded={tools} data-tour="arrange" onClick={() => setTools(!tools)}>Arrange</button>
        <button onClick={() => (setFull(!full), setTimeout(fit, 80))}>{full ? 'Smaller' : 'Full screen'}</button>
        {tools && (
          <div className="menu in-place" onClick={() => setTools(false)}>
            <button onClick={() => setSelecting(true)}>Select several</button>
            <button onClick={() => newTag()}>New tag</button>
            <button onClick={() => newArea()}>New area</button>
            {(Object.keys(deck.spots).length > 0) && <button onClick={tidy}>Tidy up</button>}
          </div>
        )}
      </div>
      {(selecting || several.size > 0) && (
        <div className="chosen">
          <b>{several.size ? `${several.size} selected` : 'Draw around cards, or tap them'}</b>
          {several.size > 0 && <><button onClick={e => openMenu([...several], e.clientX, e.clientY - 200)}>Do something</button><button onClick={() => newArea([...several])}>Put in an area</button></>}
          <button className="plain" onClick={() => (setSeveral(new Set()), setSelecting(false))}>Done</button>
        </div>
      )}
      <div className="web-info">
        {key && picked === null ? (
          <WhyLine w={{ text: keyName || '', cards: [...(near ?? [])].map(k => nodes[k].i).filter(i => i >= 0) }} open={i => web.show?.(i)} />
        ) : picked !== null ? (
          <>
            <h3><button className="link" onClick={() => open(picked)}><Name i={picked} /></button></h3>
            {deck.notes[picked] && <p>{deck.notes[picked]}</p>}
            {reasons.length === 0 && mine.length === 0 && <p>This card stands alone. Open it to find cards that connect it.</p>}
            {reasons.slice(0, 6).map(([label, r]) => <p key={label} className={'k-' + r.kind}><i aria-hidden="true" />{label}: <Names list={[...r.cards]} most={4} open={i => web.show?.(i)} /></p>)}
          </>
        ) : a.loners.length > 0 && combos.length === 0 && deck.cards.length > 0 ? (
          <p>{a.loners.length} {a.loners.length === 1 ? 'card stands' : 'cards stand'} alone: <Names list={a.loners} most={5} open={i => web.show?.(i)} /></p>
        ) : null}
        {weak.size > 0 && picked === null && <p>The glowing cards are the likeliest cuts.</p>}
        {!combosReady && <p>Combos are still loading.</p>}
        {mine.length > 0 && (
          <ul className="combo-rows">
            {mine.slice(0, 30).map(c => (
              <li key={c.i}>
                <button aria-pressed={combo === c.i} onClick={() => setCombo(c.i === combo ? null : c.i)}>
                  <strong><Names list={[...c.cards, ...c.fills]} most={6} /></strong>
                  <span>{c.gives.slice(0, 2).map(plainGain).join(', ')}{c.missing.length > 0 && <>. Needs <Names list={c.missing} /></>}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {area && (
        <Sheet title="Area" close={() => setEditing(null)}>
          <input aria-label="Area name" defaultValue={area.name} autoFocus onFocus={e => e.target.select()} onChange={e => e.target.value.trim() && setArea({ name: e.target.value.trim() })} onKeyDown={e => e.key === 'Enter' && setEditing(null)} />
          <div className="chips" role="group" aria-label="Colour">{HUES.map((h, k) => <button key={h} className="hue" aria-pressed={area.hue === k} aria-label={['Green', 'Blue', 'Purple', 'Red', 'Yellow'][k]} style={{ background: `oklch(0.7 0.12 ${h})` }} onClick={() => setArea({ hue: k })} />)}</div>
          <div className="acts"><button className="main" onClick={() => setEditing(null)}>Done</button><button onClick={() => (change(d => ({ areas: d.areas.filter(r => r.id !== editing) })), setEditing(null))}>Remove the area</button></div>
        </Sheet>
      )}
    </div>
  )
}
