import { useSyncExternalStore } from 'react'
import { ask, need, status } from './engine'
import { program, SITE } from './program'
import type { Card, Deck, Proven } from './types'

// ---- a very small store on the device ----
const open = new Promise<IDBDatabase>((yes, no) => {
  const r = indexedDB.open('lotusweft', 1)
  r.onupgradeneeded = () => ['decks', 'backups', 'things'].forEach(s => r.result.createObjectStore(s))
  r.onsuccess = () => yes(r.result)
  r.onerror = () => no(r.error)
})
async function db<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await open
  return new Promise((yes, no) => {
    const r = f(d.transaction(store, mode).objectStore(store))
    r.onsuccess = () => yes(r.result)
    r.onerror = () => no(r.error)
  })
}
const put = (s: string, k: string, v: unknown) => db(s, 'readwrite', o => o.put(v, k))
const all = <T>(s: string) => db<T[]>(s, 'readonly', o => o.getAll())

/** Saved decks name cards by Oracle id, because positions change with every day's data. */
type Saved = { id: string; name: string; changed: number; goal: number; plan: Record<string, number>; targets: Record<string, number>; never: string[]
  cards: Record<string, string>; deck: Omit<Deck, 'id' | 'name' | 'changed' | 'goal' | 'plan' | 'targets' | 'never'> }

const used = (d: Deck) => [...new Set([...d.commanders, ...d.cards.map(c => c[0]), ...d.maybe, ...d.liked, ...d.passed, ...d.mine, ...d.roles.map(r => r[0]), ...d.proven.flatMap(p => p.cards), ...d.tags.flatMap(t => t.cards), ...[...Object.keys(d.spots), ...d.locks, ...Object.keys(d.notes)].filter(k => /^\d+$/.test(k)).map(Number)])]

/** Oracle ids already asked for, so a deck can be written at once when the page is closing. */
const known = new Map<number, string>()
async function learn(list: number[]) {
  const fresh = list.filter(c => !known.has(c))
  if (fresh.length) (await ask<string[]>('ids', fresh)).forEach((id, k) => known.set(fresh[k], id))
}

async function pack(d: Deck): Promise<Saved> {
  const list = used(d)
  await learn(list)
  const ids = list.map(c => known.get(c)!)
  const { id, name, changed, goal, plan, targets, never, ...deck } = d
  return { id, name, changed, goal, plan, targets, never, cards: Object.fromEntries(list.map((c, k) => [c, ids[k]])), deck }
}

async function unpack(s: Saved): Promise<Deck> {
  const olds = Object.keys(s.cards).map(Number)
  const now = await ask<(number | null)[]>('resolve', Object.values(s.cards))
  const to = new Map(olds.map((o, k) => [o, now[k]]))
  const one = (c: number) => to.get(c) ?? -1
  const list = (l: number[] = []) => l.map(one).filter(c => c >= 0)
  const d = s.deck
  // Keys are card numbers, or names of junctions, which stay as they are.
  const moved = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [/^\d+$/.test(k) ? one(Number(k)) : k, v] as [string | number, T]).filter(x => x[0] !== -1)) as Record<string, T>
  return {
    ...blank(), id: s.id, name: s.name, changed: s.changed, goal: s.goal, plan: s.plan, targets: s.targets, never: s.never,
    commanders: list(d.commanders), maybe: list(d.maybe), liked: list(d.liked), passed: list(d.passed), mine: list(d.mine),
    cards: d.cards.map(([c, n]) => [one(c), n] as [number, number]).filter(c => c[0] >= 0),
    roles: d.roles.map(([c, r, y]) => [one(c), r, y] as [number, string, boolean]).filter(c => c[0] >= 0),
    proven: d.proven.map(p => ({ ...p, cards: list(p.cards) })),
    tags: (d.tags ?? []).map(t => ({ ...t, cards: list(t.cards) })), order: d.order ?? [],
    spots: moved(d.spots ?? {}), notes: moved(d.notes ?? {}), locks: Object.keys(moved(Object.fromEntries((d.locks ?? []).map(k => [k, 1])))), areas: d.areas ?? [],
  }
}

export const blank = (): Deck => ({
  id: crypto.randomUUID?.() ?? String(Math.random()).slice(2), name: '', changed: Date.now(), commanders: [], cards: [], maybe: [], plan: {}, liked: [], passed: [],
  targets: {}, roles: [], never: [], goal: 3, proven: [], mine: [], tags: [], order: [], spots: {}, locks: [], areas: [], notes: {},
})

// ---- what the screens read ----
export const store = {
  decks: [] as Deck[], now: null as Deck | null, owned: new Set<string>(), rulings: {} as Record<string, boolean>, turn: 0, loaded: false,
  /** A deck from a link, looked at but not kept. */
  guest: false,
  size: (localStorage.getItem('size') ?? 'small') as 'small' | 'readable', light: localStorage.getItem('light') ?? 'auto', ideas: localStorage.getItem('ideas') ?? 'big', sound: localStorage.getItem('sound') ?? 'on',
}
const listeners = new Set<() => void>()
const tell = () => {
  store.turn++
  listeners.forEach(l => l())
}
export const useStore = () => (useSyncExternalStore(l => (listeners.add(l), () => void listeners.delete(l)), () => store.turn), store)

let past: Deck[] = []
let future: Deck[] = []
export const canUndo = () => past.length > 0
export const canRedo = () => future.length > 0

export async function load() {
  const saved = await all<Saved>('decks')
  store.decks = (await Promise.all(saved.map(unpack))).sort((a, b) => b.changed - a.changed)
  store.owned = new Set((await db<string[]>('things', 'readonly', o => o.get('owned'))) ?? [])
  store.rulings = (await db<Record<string, boolean>>('things', 'readonly', o => o.get('rulings'))) ?? {}
  const rescue = JSON.parse(localStorage.getItem('rescue') ?? 'null') as { data: string; deck: Deck } | null
  localStorage.removeItem('rescue')
  if (rescue && rescue.data === status.manifest?.files.cards.file && !store.decks.some(d => d.id === rescue.deck.id && d.changed >= rescue.deck.changed)) {
    store.decks = [rescue.deck, ...store.decks.filter(d => d.id !== rescue.deck.id)]
    save(rescue.deck)
  }
  store.now = store.decks.find(d => d.id === localStorage.getItem('last')) ?? null
  store.loaded = true
  tell()
}

// ---- what an account keeps in step ----
export const onSaved = { current: () => {} }
type Kept = { changed: number; body: unknown }
const stamp = (k: string) => Number(localStorage.getItem('at:' + k)) || 1
/** Everything on this device that belongs in an account, by key. */
export async function mine() {
  const out = new Map<string, Kept>()
  const decks = await all<Saved>('decks')
  decks.forEach(d => out.set('deck/' + d.id, { changed: d.changed, body: d }))
  const here = new Set(decks.map(d => d.id))
  for (const k of await db<string[]>('backups', 'readonly', o => o.getAllKeys())) {
    const [v, id, when] = k.split('/')
    if (v === 'v' && here.has(id)) out.set(k, { changed: Number(when), body: await db('backups', 'readonly', o => o.get(k)) })
  }
  if (store.owned.size || stamp('owned') > 1) out.set('owned', { changed: stamp('owned'), body: [...store.owned] })
  if (Object.keys(store.rulings).length || stamp('rulings') > 1) out.set('rulings', { changed: stamp('rulings'), body: store.rulings })
  return out
}
/** Puts something from the account on this device, unless it was changed here in the meantime. */
export async function take(key: string, body: unknown, changed: number) {
  if (key === 'owned' || key === 'rulings') {
    // The first time, what was marked on this device is added to what the account has.
    const first = stamp(key) === 1
    if (key === 'owned') store.owned = new Set([...(body as string[]), ...(first ? store.owned : [])])
    else store.rulings = { ...(first ? store.rulings : {}), ...(body as Record<string, boolean>) }
    localStorage.setItem('at:' + key, String(changed))
    await put('things', key, key === 'owned' ? [...store.owned] : store.rulings)
  } else if (key.startsWith('v/')) {
    await db('backups', 'readwrite', o => (body ? o.put(body, key) : o.delete(key)))
  } else if (key.startsWith('deck/')) {
    const id = key.slice(5)
    const old = store.decks.find(d => d.id === id)
    if (old && old.changed >= changed) return
    if (body) {
      const d = await unpack(body as Saved)
      // Somebody may have changed it while this was read.
      if ((store.decks.find(x => x.id === id)?.changed ?? 0) >= changed) return
      await put('decks', id, body)
      store.decks = [d, ...store.decks.filter(x => x.id !== id)].sort((a, b) => b.changed - a.changed)
      if (store.now?.id === id && !store.guest) {
        past = [...past.slice(-99), store.now]
        future = []
        store.now = d
      }
    } else {
      clearTimeout(saving.get(id))
      saving.delete(id)
      await db('decks', 'readwrite', o => o.delete(id))
      store.decks = store.decks.filter(x => x.id !== id)
      if (store.now?.id === id && !store.guest) store.now = null
    }
  }
  tell()
}
/** Things removed on this device, so an account removes them too instead of bringing them back. */
export const gone = async () => (await db<Record<string, number> | undefined>('things', 'readonly', o => o.get('gone'))) ?? {}
async function markGone(keys: string[]) {
  await put('things', 'gone', { ...(await gone()), ...Object.fromEntries(keys.map(k => [k, Date.now()])) })
  onSaved.current()
}
export async function tellGone(keys: string[]) {
  const g = await gone()
  keys.forEach(k => delete g[k])
  await put('things', 'gone', g)
}
/** Takes every deck off this device, after they are safe in an account. */
export async function emptyDevice() {
  saving.forEach(t => clearTimeout(t))
  saving.clear()
  for (const s of ['decks', 'backups', 'things']) await db(s, 'readwrite', o => o.clear())
  ;['last', 'rescue', 'at:owned', 'at:rulings'].forEach(k => localStorage.removeItem(k))
  store.decks = []
  store.now = null
  store.owned = new Set()
  store.rulings = {}
  tell()
}

/** Other tabs with the site open hear about every saved deck, so an old copy never overwrites a newer one. */
const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('decks')
if (tabs) tabs.onmessage = async ({ data: { id, changed } }: MessageEvent<{ id: string; changed: number }>) => {
  if (!store.loaded) return
  const s = await db<Saved | undefined>('decks', 'readonly', o => o.get(id))
  await take('deck/' + id, s ?? null, s?.changed ?? changed)
}
const saving = new Map<string, number>()
function save(d: Deck) {
  clearTimeout(saving.get(d.id))
  void learn(used(d))
  saving.set(d.id, setTimeout(() => void write(d), 250) as unknown as number)
}
async function write(d: Deck) {
  saving.delete(d.id)
  const s = await pack(d)
  await put('decks', d.id, s)
  tabs?.postMessage({ id: d.id, changed: d.changed })
  // A quiet copy every ten minutes of work, twenty at most.
  const key = `${d.id}/${Math.floor(d.changed / 600000)}`
  await put('backups', key, s)
  const keys = (await db<string[]>('backups', 'readonly', o => o.getAllKeys())).filter(k => k.startsWith(d.id)).sort()
  for (const k of keys.slice(0, -20)) await db('backups', 'readwrite', o => o.delete(k))
  onSaved.current()
}
const hurry = () => {
  if (!store.now || !saving.has(store.now.id)) return
  clearTimeout(saving.get(store.now.id))
  // The page may close before the slower save ends, so this copy is kept at once.
  try { localStorage.setItem('rescue', JSON.stringify({ data: status.manifest?.files.cards.file, deck: store.now })) } catch { /* no room */ }
  void write(store.now)
}
addEventListener('pagehide', hurry)
addEventListener('visibilitychange', () => document.hidden && hurry())

function show(d: Deck) {
  store.now = d
  store.decks = [d, ...store.decks.filter(x => x.id !== d.id)]
  save(d)
  tell()
}

/** Always later than before, even where the clock of another device runs ahead. */
const later = (d: Deck) => Math.max(Date.now(), d.changed + 1)

export const refuse = { current: () => {} }
/** Every change goes through here, so every change can be undone. */
export function change(f: (d: Deck) => Partial<Deck>) {
  const d = store.now
  if (!d) return
  if (store.guest) return refuse.current()
  past = [...past.slice(-99), d]
  future = []
  show({ ...d, ...f(d), changed: later(d) })
}
export function undo() {
  const d = past.pop()
  if (!d || !store.now) return
  future.push(store.now)
  show({ ...d, changed: later(store.now) })
}
export function redo() {
  const d = future.pop()
  if (!d || !store.now) return
  past.push(store.now)
  show({ ...d, changed: later(store.now) })
}
/** Whether leaving a deck should land on the list of decks rather than the top of the front page. */
export const aim = { decks: false }
export function toDecks() {
  aim.decks = true
  openDeck(null)
}
export function openDeck(d: Deck | null) {
  past = []
  future = []
  store.now = d
  store.guest = false
  d ? localStorage.setItem('last', d.id) : localStorage.removeItem('last')
  if (d && !store.decks.some(x => x.id === d.id)) return show(d)
  tell()
}
export function visit(d: Deck) {
  past = []
  future = []
  store.now = d
  store.guest = true
  tell()
}
/** Takes a deck away, and hands back a way to bring it and its older versions back. */
export async function removeDeck(d: Deck) {
  clearTimeout(saving.get(d.id))
  saving.delete(d.id)
  await db('decks', 'readwrite', o => o.delete(d.id))
  const named = (await db<string[]>('backups', 'readonly', o => o.getAllKeys())).filter(k => k.startsWith(`v/${d.id}/`))
  const kept = await Promise.all(named.map(async k => [k, await db('backups', 'readonly', o => o.get(k))] as const))
  for (const k of named) await db('backups', 'readwrite', o => o.delete(k))
  store.decks = store.decks.filter(x => x.id !== d.id)
  tell()
  tabs?.postMessage({ id: d.id, changed: later(d) })
  await markGone(['deck/' + d.id, ...named])
  return async () => {
    const back = { ...d, changed: later(d) }
    store.decks = [back, ...store.decks.filter(x => x.id !== d.id)]
    tell()
    for (const [k, v] of kept) await put('backups', k, v)
    await write(back)
    await tellGone(['deck/' + d.id, ...named])
  }
}
export async function backups(id: string): Promise<{ when: number; deck: () => Promise<Deck> }[]> {
  const list = (await Promise.all((await db<string[]>('backups', 'readonly', o => o.getAllKeys())).filter(k => k.startsWith(id)).map(k => db<Saved>('backups', 'readonly', o => o.get(k))))).sort((a, b) => b.changed - a.changed)
  return list.map(s => ({ when: s.changed, deck: () => unpack(s) }))
}

// ---- named versions ----
export type Version = { key: string; name: string; when: number; deck: () => Promise<Deck> }
export async function saveVersion(name: string) {
  const d = store.now
  if (d && !store.guest) await put('backups', `v/${d.id}/${Date.now()}`, { ...(await pack(d)), name })
  onSaved.current()
}
export async function versions(id: string): Promise<Version[]> {
  const keys = (await db<string[]>('backups', 'readonly', o => o.getAllKeys())).filter(k => k.startsWith(`v/${id}/`)).sort().reverse()
  return Promise.all(keys.map(async key => {
    const s = await db<Saved>('backups', 'readonly', o => o.get(key))
    return { key, name: s.name, when: Number(key.split('/')[2]), deck: () => unpack(s) }
  }))
}
export const dropVersion = (key: string) => db('backups', 'readwrite', o => o.delete(key)).then(() => markGone([key]))

export const count = (d: Deck, c: number) => d.cards.find(x => x[0] === c)?.[1] ?? 0
export const has = (d: Deck, c: number) => d.commanders.includes(c) || count(d, c) > 0
export const size = (d: Deck) => d.commanders.length + d.cards.reduce((n, c) => n + c[1], 0)
const without = (l: number[], c: number) => l.filter(x => x !== c)

export const setCount = (c: number, n: number) =>
  change(d => ({ cards: n > 0 ? (count(d, c) ? d.cards.map(x => (x[0] === c ? [c, n] : x) as [number, number]) : [...d.cards, [c, n]]) : d.cards.filter(x => x[0] !== c), passed: n > 0 ? without(d.passed, c) : d.passed }))
export const add = (c: number) => change(d => ({ cards: count(d, c) ? d.cards : [...d.cards, [c, 1]], liked: [...without(d.liked, c), c], passed: without(d.passed, c), maybe: without(d.maybe, c) }))
export const cut = (c: number) => change(d => ({ cards: d.cards.filter(x => x[0] !== c), commanders: without(d.commanders, c) }))
export const swap = (out: number, into: number) => change(d => ({ cards: [...d.cards.filter(x => x[0] !== out && x[0] !== into), [into, 1]], liked: [...without(d.liked, into), into], passed: without(d.passed, into) }))
export const pass = (c: number) => change(d => ({ passed: [...without(d.passed, c), c], maybe: without(d.maybe, c) }))
export const maybe = (c: number) => change(d => ({ maybe: [...without(d.maybe, c), c] }))
export const setCommander = (c: number, second = false) =>
  change(d => ({ commanders: second ? [...d.commanders.slice(0, 1), c] : [c], cards: d.cards.filter(x => x[0] !== c) }))

/** Whether two commanders may lead together. */
export function pairs(a?: Card, b?: Card): boolean {
  if (!a || !b || a.i === b.i) return false
  const has = (c: Card, r: RegExp) => r.exec([c.x, ...c.f.map(f => f.x)].join('\n'))
  const plain = /(^|\n|, )partner\s*(\(|,|\n|$)/i, kind = /partner—([^\n(]+)/i, named = /partner with ([^\n(]+)/i
  const one = (x: Card, y: Card) => !!has(x, /choose a background/i) && y.y.includes('Background') || !!has(x, /doctor.s companion/i) && /Time Lord Doctor/.test(y.y) || has(x, named)?.[1].trim() === y.n
  const [ka, kb] = [has(a, kind)?.[1].trim(), has(b, kind)?.[1].trim()]
  return !!(has(a, plain) && has(b, plain)) || !!(ka && ka === kb) || !!(has(a, /friends forever/i) && has(b, /friends forever/i)) || one(a, b) || one(b, a)
}
export const PAIRS = `(is:partner or t:background or t:doctor or o:"friends forever" or o:"doctor's companion" or o:"choose a background")`

/** Moves a card between jobs or tags: out of one, into another. */
export function retag(c: number, to: string, from?: string) {
  const [kind, id] = to.split(/:(.*)/)
  const [was, old] = (from ?? '').split(/:(.*)/)
  change(d => {
    // A tag is the player's own note: it never takes a card out of its job.
    const out = was === 'role' && old !== id && kind !== 'tag'
    const roles = d.roles.filter(r => !(r[0] === c && ((kind === 'role' && r[1] === id) || (out && r[1] === old))))
    if (out) roles.push([c, old, false])
    if (kind === 'role') roles.push([c, id, true])
    return {
      roles,
      tags: d.tags.map(t => (kind === 'tag' && t.id === id ? { ...t, cards: [...without(t.cards, c), c] } : was === 'tag' && t.id === old ? { ...t, cards: without(t.cards, c) } : t)),
      cards: has(d, c) ? d.cards : [...d.cards, [c, 1]], maybe: without(d.maybe, c), passed: without(d.passed, c),
    }
  })
}
export function newTag(name = 'New tag', cards: number[] = []) {
  const id = Math.random().toString(36).slice(2, 8)
  const taken = new Set(store.now?.tags.map(t => t.name))
  let n = 1
  while (taken.has(n > 1 ? `${name} ${n}` : name)) n++
  change(d => ({ tags: [...d.tags, { id, name: n > 1 ? `${name} ${n}` : name, cards }], order: ['tag:' + id, ...d.order] }))
  return id
}

export async function own(id: string, yes: boolean) {
  yes ? store.owned.add(id) : store.owned.delete(id)
  tell()
  localStorage.setItem('at:owned', String(Date.now()))
  await put('things', 'owned', [...store.owned])
  onSaved.current()
}
export async function rule(cards: number[], works: boolean | null) {
  const key = (await ask<string[]>('ids', cards)).sort().join('+')
  works === null ? delete store.rulings[key] : (store.rulings[key] = works)
  tell()
  localStorage.setItem('at:rulings', String(Date.now()))
  await put('things', 'rulings', store.rulings)
  onSaved.current()
}
export const saveProven = (p: Proven) => change(d => ({ proven: [...d.proven.filter(x => x.cards.join() !== p.cards.join()), p] }))
export function setting(k: 'size' | 'light' | 'ideas' | 'sound', v: string) {
  localStorage.setItem(k, v)
  ;(store as Record<string, unknown>)[k] = v
  tell()
}

/** The part of a deck the engine reads. */
export const plain = (d: Deck) => ({ commanders: d.commanders, cards: d.cards, plan: d.plan, liked: d.liked, passed: d.passed, targets: d.targets, roles: d.roles, never: d.never })

// ---- share links: the whole deck is in the link ----
const hex = (id: string) => id.replaceAll('-', '').match(/../g)!.map(x => parseInt(x, 16))
/** A deck as a file of its own, with tags, places and notes. */
export const toFile = async (d: Deck) => JSON.stringify({ lotusdeck: 1, ...(await pack(d)) })
export async function fromFile(text: string): Promise<Deck | null> {
  if (!text.startsWith('{"lotusdeck":1,')) return null
  // A copy of its own, so opening an old file never overwrites the deck it came from.
  return { ...(await unpack(JSON.parse(text))), id: blank().id, changed: Date.now() }
}
export async function link(d: Deck) {
  const list: [number, number][] = [...d.commanders.map(c => [c, 1] as [number, number]), ...d.cards]
  const cards = await need(list.map(c => c[0]))
  const name = new TextEncoder().encode(d.name.slice(0, 80))
  const out = [1, d.commanders.length, name.length, ...name]
  cards.forEach((c, k) => out.push(Math.min(list[k][1], 255), ...hex(c.id)))
  // No copies of a card means it is a maybe.
  ;(await need(d.maybe)).forEach(c => out.push(0, ...hex(c.id)))
  const text = btoa(String.fromCharCode(...out)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
  return (program ? SITE : new URL('./', location.href).href) + '#d=' + text
}
export async function fromLink(hash: string): Promise<Deck | null> {
  const m = /#d=([\w-]+)/.exec(hash)
  if (!m) return null
  const b = Uint8Array.from(atob(m[1].replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
  if (b[0] !== 1) return null
  const at = 3 + b[2]
  const ids: string[] = []
  const counts: number[] = []
  for (let i = at; i + 17 <= b.length; i += 17) {
    counts.push(b[i])
    ids.push([...b.slice(i + 1, i + 17)].map(x => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-'))
  }
  const found = await ask<(number | null)[]>('resolve', ids)
  const d = blank()
  d.name = new TextDecoder().decode(b.slice(3, at)) || 'Shared deck'
  found.forEach((c, k) => {
    if (c !== null) k < b[1] ? d.commanders.push(c) : counts[k] ? d.cards.push([c, counts[k]]) : d.maybe.push(c)
  })
  return d
}
