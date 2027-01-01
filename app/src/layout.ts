import type { Analysis, Combo, Deck, Link } from './types'

export type Kind = 'combo' | 'synergy' | 'multiplier' | 'clash'
export type Node = {
  /** The card's number, or the theme or tag for a junction. */
  key: string; i: number; hub: boolean; own: boolean; say: string; count: number
  w: number; h: number; x: number; y: number; hx: number; hy: number; vx: number; vy: number
  boss: boolean; ghost: boolean; fixed: boolean; pull: number
}
export type Thread = { a: number; b: number; kind: Kind; s: number; key: string; c?: number }
export type Spot = { x: number; y: number }
export const kindOf = (l: Link): Kind => (l.kind === 'multiplier' || l.kind === 'clash' ? l.kind : 'synergy')
const W = 50
const H = 70

/** Lets the cards find their places: threads pull, cards push, and nothing ends up under anything else. */
function settle(nodes: Node[], edges: [number, number, number][], steps: number, wide: number) {
  const n = nodes.length
  for (let s = 0; s < steps; s++) {
    const heat = 1 - s / steps
    for (let a = 0; a < n; a++) {
      const p = nodes[a]
      for (let b = a + 1; b < n; b++) {
        const q = nodes[b]
        if (p.fixed && q.fixed) continue
        const dx = p.x - q.x || (a % 7) - 3.5
        const dy = p.y - q.y
        const d2 = Math.max(dx * dx + dy * dy, 100)
        const f = (p.hub && q.hub ? 90000 : 9000) / d2 / Math.sqrt(d2)
        p.vx += dx * f
        p.vy += dy * f
        q.vx -= dx * f
        q.vy -= dy * f
      }
      p.vx -= p.x * 0.011 * p.pull
      p.vy -= p.y * 0.011 * p.pull * wide
    }
    for (const [a, b, w] of edges) {
      const p = nodes[a]
      const q = nodes[b]
      const dx = q.x - p.x
      const dy = q.y - p.y
      const d = Math.hypot(dx, dy) || 1
      const f = ((d - 90) / d) * 0.03 * w
      p.vx += dx * f
      p.vy += dy * f
      q.vx -= dx * f
      q.vy -= dy * f
    }
    for (const p of nodes) {
      const v = Math.hypot(p.vx, p.vy)
      const m = p.fixed ? 0 : Math.min(v, 2 + 30 * heat) / (v || 1)
      p.x += p.vx * m
      p.y += p.vy * m
      p.vx *= 0.5
      p.vy *= 0.5
    }
    if (heat < 0.5) apart(nodes)
  }
  for (let k = 0; k < 250 && apart(nodes); k++);
}

/** Moves overlapping boxes apart along the shorter way out. */
export function apart(nodes: Node[]) {
  let hit = false
  for (let a = 0; a < nodes.length; a++)
    for (let b = a + 1; b < nodes.length; b++) {
      const p = nodes[a]
      const q = nodes[b]
      const ox = (p.w + q.w) / 2 + 12 - Math.abs(p.x - q.x)
      const oy = (p.h + q.h) / 2 + 12 - Math.abs(p.y - q.y)
      if (ox <= 0.5 || oy <= 0.5 || (p.fixed && q.fixed)) continue
      hit = true
      const own = p.fixed ? 0 : q.fixed ? 1 : p.boss ? 0.1 : q.boss ? 0.9 : 0.5
      if (ox < oy) {
        const s = p.x < q.x ? -1 : 1
        p.x += s * ox * own
        q.x -= s * ox * (1 - own)
      } else {
        const s = p.y < q.y ? -1 : 1
        p.y += s * oy * own
        q.y -= s * oy * (1 - own)
      }
    }
  return hit
}

/**
 * A theme shared by many cards becomes a junction with its name on it. One thread from each
 * card to the junction says the same as hundreds of threads between every pair.
 */
export function build(a: Analysis, deck: Deck, combos: Combo[], ghosts: number[], seen: Map<string, Spot>, wide: number) {
  const land = new Set(a.roles.find(r => r.id === 'land')?.cards)
  const partners = new Map<number, Set<number>>()
  const meet = (x: number, y: number) => {
    if (x === y) return
    ;(partners.get(x) ?? partners.set(x, new Set()).get(x)!).add(y)
    ;(partners.get(y) ?? partners.set(y, new Set()).get(y)!).add(x)
  }
  for (const l of a.links) if (l.kind !== 'clash') meet(l.a, l.b)
  for (const c of combos) for (const x of [...c.cards, ...c.fills]) for (const y of c.cards) meet(x, y)
  const placed = new Set([...Object.keys(deck.spots).map(Number), ...deck.tags.flatMap(t => t.cards)])
  const list = [...new Set([...deck.commanders, ...deck.cards.map(c => c[0]), ...ghosts])].filter(i => !land.has(i) || partners.has(i) || placed.has(i) || deck.commanders.includes(i))
  const themes = new Map<string, { label: string; links: Link[]; cards: Set<number> }>()
  for (const l of a.links) {
    if (kindOf(l) !== 'synergy') continue
    const t = themes.get(l.key) ?? { label: l.label, links: [], cards: new Set() }
    t.links.push(l)
    t.cards.add(l.a).add(l.b)
    themes.set(l.key, t)
  }
  const hubs = [...themes].filter(([, t]) => t.links.length >= 8 && t.cards.size >= 5).sort((x, y) => y[1].cards.size - x[1].cards.size)
  const arranged = Object.keys(deck.spots).length > 0
  const old = new Map(seen)
  for (const [k, [x, y]] of Object.entries(deck.spots)) old.set(k, { x, y })
  const top = Math.max(1, ...[...partners.values()].map(s => s.size))
  const make = (key: string, k: number, extra: Partial<Node>): Node => {
    let p = old.get(key)
    if (!p) {
      // Something new starts beside what it works with.
      const near = [...(partners.get(Number(key)) ?? [])].map(i => old.get(String(i))).filter(s => !!s).slice(0, 6)
      const r = 60 + 24 * Math.sqrt(k)
      p = near.length ? { x: near.reduce((n, s) => n + s.x, 0) / near.length + 20, y: near.reduce((n, s) => n + s.y, 0) / near.length + 20 } : { x: r * Math.cos(k * 2.4) * 1.15, y: r * Math.sin(k * 2.4) }
    }
    return { key, i: -1, hub: false, own: false, say: '', count: 0, w: W, h: H, ...p, hx: 0, hy: 0, vx: 0, vy: 0, boss: false, ghost: false, fixed: arranged && key in deck.spots, pull: 1, ...extra }
  }
  const nodes = list.map((i, k) => {
    const boss = deck.commanders.includes(i)
    const n = partners.get(i)?.size ?? 0
    // The better connected, the bigger.
    const s = boss ? 1.6 : 0.82 + 0.5 * Math.sqrt(n / top)
    return make(String(i), k, { i, w: W * s, h: H * s, boss, ghost: ghosts.includes(i), pull: boss ? 5 : n ? 1 : 1.5, ...(boss && !old.has(String(i)) ? { x: deck.commanders.indexOf(i) * 90, y: 0 } : {}) })
  })
  const at = new Map(nodes.map((p, k) => [p.key, k]))
  const junction = (key: string, say: string, count: number, k: number, own: boolean) => {
    at.set(key, nodes.length)
    nodes.push(make(key, k, { hub: true, own, say, count, w: (say.length + 3) * 8 + 24, h: 28, pull: 1.3 }))
  }
  hubs.forEach(([key, t], k) => junction(key, t.label, t.cards.size, k * 6 + 3, false))
  deck.tags.forEach((t, k) => junction('tag:' + t.id, t.name, t.cards.length, 8 + k * 5, true))
  const threads: Thread[] = []
  const edges: [number, number, number][] = []
  const hang = (cards: Iterable<number>, key: string, s: number, w: number) => {
    const hub = at.get(key)!
    for (const c of cards) {
      const n = at.get(String(c))
      if (n === undefined) continue
      threads.push({ a: n, b: hub, kind: 'synergy', s, key })
      edges.push([n, hub, w])
    }
  }
  // A small theme holds its cards closer than one that half the deck shares.
  for (const [key, t] of hubs) hang(t.cards, key, t.links[0].s, Math.min(1.6, 9 / t.cards.size + 0.25))
  for (const t of deck.tags) hang(t.cards, 'tag:' + t.id, 1, 1.2)
  const big = new Set(hubs.map(h => h[0]))
  for (const l of a.links) {
    const kind = kindOf(l)
    const p = at.get(String(l.a))
    const q = at.get(String(l.b))
    if (p === undefined || q === undefined || p === q || (kind === 'synergy' && big.has(l.key))) continue
    threads.push({ a: p, b: q, kind, s: l.s, key: l.key })
    if (kind !== 'clash') edges.push([p, q, l.s * 0.7])
  }
  for (const c of combos) {
    const all = [...new Set([...c.cards, ...c.fills])].map(i => at.get(String(i))).filter(x => x !== undefined)
    for (let x = 0; x < all.length; x++) for (let y = x + 1; y < all.length; y++) {
      threads.push({ a: all[x], b: all[y], kind: 'combo', s: 1, key: '', c: c.i })
      edges.push([all[x], all[y], 2])
    }
  }
  if (nodes.some(p => !p.fixed)) settle(nodes, edges, nodes.filter(p => old.has(p.key)).length > nodes.length * 0.7 ? 60 : 300, wide)
  for (const p of nodes) [p.hx, p.hy] = [p.x, p.y]
  return { nodes, at, threads }
}
