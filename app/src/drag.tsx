import { useEffect, useReducer, useRef } from 'react'
import { card, useCard } from './engine'
import { buzz, sound } from './feel'
import { openMenu } from './menu'
import { Picture, toast } from './pieces'
import { add, change, has, newTag, pass, retag, setCommander, store, undo } from './store'

/** What is being carried: a card, with the stack it came from, or a whole stack. */
export type Thing = { card: number; from?: string; also?: number[] } | { stack: string; name: string }

let now: { thing: Thing; x: number; y: number; over: Element | null; from: DOMRect | null; quiet?: boolean; into?: string | null } | null = null
let render = () => {}
const finger = () => matchMedia('(pointer: coarse)').matches
const isCard = (t: Thing): t is { card: number; from?: string; also?: number[] } => 'card' in t

/** The web tells us how to put a card down at a point on the screen. */
export const web: {
  put?: (card: number, x: number, y: number) => void
  where?: (card: number) => { x: number; y: number } | null
  show?: (card: number) => boolean
} = {}
export const swapper: { open: (card: number, out: number) => void } = { open: () => {} }
export const carrying = () => now !== null

// A page that scrolls while you carry something is the quickest way to ruin it. Safari only
// listens to this if it was there before the finger came down.
document.addEventListener('touchmove', e => now && e.preventDefault(), { passive: false })
document.addEventListener('contextmenu', e => (now || (e.target as HTMLElement).closest?.('.card, .strip')) && matchMedia('(pointer: coarse)').matches && e.preventDefault())

/** Spread on anything that can be picked up. Mouse: just drag. Finger: hold for a moment first. */
export const grab = (thing: Thing) => ({
  ...(isCard(thing) ? { 'data-card': thing.card, 'data-from': thing.from } : {}),
  onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0 || now) return
    const el = e.currentTarget as HTMLElement
    const [x0, y0, id, mouse] = [e.clientX, e.clientY, e.pointerId, e.pointerType === 'mouse']
    const stop = () => {
      clearTimeout(wait)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', stop)
      removeEventListener('pointercancel', stop)
    }
    const go = (x: number, y: number) => {
      stop()
      lift(thing, x, y, id, el.getBoundingClientRect())
    }
    const wait = mouse ? undefined : setTimeout(() => (buzz(), go(x0, y0)), 240)
    const move = (m: PointerEvent) => {
      if (m.pointerId !== id) return
      const far = Math.hypot(m.clientX - x0, m.clientY - y0)
      if (mouse ? far > 5 : false) go(m.clientX, m.clientY)
      else if (!mouse && far > 9) stop()
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', stop)
    addEventListener('pointercancel', stop)
  },
  onDragStart: (e: React.DragEvent) => e.preventDefault(),
})

/** Starts carrying. `quiet` shows only the places to drop, for things that move by themselves. */
export function lift(thing: Thing, x: number, y: number, id: number, from: DOMRect | null, quiet = false) {
  now = { thing, x, y, over: null, from, quiet }
  const [x0, y0] = [x, y]
  if (!quiet) sound('pick')
  document.documentElement.dataset.carry = isCard(thing) ? 'card' : 'stack'
  getSelection()?.removeAllRanges()
  render()
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id || !now) return
    now.x = e.clientX
    now.y = e.clientY
    look()
  }
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', end)
    removeEventListener('pointercancel', end)
    removeEventListener('keydown', key)
    clearInterval(scroll)
    // The stack under the finger as it leaves, not where it was at the last move.
    if (now && e.type === 'pointerup') ((now.x = e.clientX), (now.y = e.clientY), look())
    const was = now
    const over = e.type === 'pointerup' ? now?.over : null
    was?.over?.removeAttribute('data-over')
    now = null
    delete document.documentElement.dataset.carry
    // Letting go is not a click on whatever happens to be underneath.
    const eat = (c: Event) => (c.stopPropagation(), c.preventDefault())
    addEventListener('click', eat, { capture: true, once: true })
    setTimeout(() => removeEventListener('click', eat, { capture: true }), 60)
    // Held and let go on the spot: that asks for the menu.
    if (was && !quiet && isCard(thing) && e.type === 'pointerup' && e.pointerType !== 'mouse' && Math.hypot(was.x - x0, was.y - y0) < 10) openMenu([thing.card], was.x, was.y, thing.from)
    else if (was && over) drop(was.thing, (over as HTMLElement).dataset.drop!, was.x, was.y)
    render()
  }
  const key = (e: KeyboardEvent) => e.key === 'Escape' && end(new PointerEvent('pointercancel', { pointerId: id }))
  // Near the top or bottom of a list, the list comes along.
  // Not before the finger has set off: a list that runs away the moment a card is lifted is no help.
  let off = false
  const scroll = setInterval(() => {
    if (!now || !(off ||= Math.hypot(now.x - x0, now.y - y0) > 16)) return
    let el = document.elementFromPoint(now.x, now.y)
    while (el && !(el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement
    if (!el) return
    const r = el.getBoundingClientRect()
    // The places to drop lie over the bottom of the list, so its lower edge is where they begin.
    const low = Math.min(r.bottom, document.querySelector('.places:not(.few)')?.getBoundingClientRect().top ?? r.bottom)
    const edge = Math.min(70, (low - r.top) / 4)
    const by = now.y < r.top + edge ? now.y - r.top - edge : now.y > low - edge ? Math.min(edge, now.y - low + edge) : 0
    if (by) (el.scrollBy(0, by * 0.2), look())
  }, 16)
  addEventListener('pointermove', move)
  addEventListener('pointerup', end)
  addEventListener('pointercancel', end)
  addEventListener('keydown', key)
  look()
}

function look() {
  if (!now) return
  const stack = !isCard(now.thing)
  let el: Element | null = document.elementFromPoint(now.x, now.y)?.closest('[data-drop]') ?? null
  while (el && !fits(now.thing, (el as HTMLElement).dataset.drop!, stack)) el = el.parentElement?.closest('[data-drop]') ?? null
  if (el === now.over) return
  now.over?.removeAttribute('data-over')
  el?.setAttribute('data-over', '')
  now.over = el
  now.into = (el as HTMLElement | null)?.dataset.name ?? (el?.tagName === 'SPAN' ? el.textContent : null)
  render()
}
function fits(t: Thing, to: string, stack: boolean) {
  if (stack) return /^(role|tag|stack):/.test(to) && to !== (t as { stack: string }).stack
  const { card: c, from } = t as { card: number; from?: string }
  const inside = !!store.now && has(store.now, c)
  if (to.startsWith('swap:')) return !inside && store.now!.cards.length > 20
  if (to === 'web') return !now?.quiet
  if (to === 'deck') return !inside
  return to !== from && to !== 'role:land' && !to.startsWith('stack:')
}

function drop(t: Thing, to: string, x: number, y: number) {
  const did = (text: string) => toast(text, ['Undo', undo])
  if (!isCard(t)) {
    const all = [...document.querySelectorAll<HTMLElement>('.stacks > [data-drop]')].map(e => e.dataset.drop!)
    const list = all.filter(s => s !== t.stack)
    const at = list.indexOf(to)
    // Dropped further down than it came from: it goes after. Further up: before.
    list.splice(all.indexOf(t.stack) < all.indexOf(to) ? at + 1 : at, 0, t.stack)
    return change(() => ({ order: list }))
  }
  const c = t.card
  const name = card(c)?.n.split(' // ')[0] ?? 'Card'
  const d = store.now
  if (to === 'web') return web.put?.(c, x, y)
  if (!d) return
  const all = [c, ...(t.also ?? [])]
  const many = all.length > 1 ? `${all.length} cards` : name
  sound(to === 'cut' || to === 'pass' ? 'cut' : 'drop')
  if (to.startsWith('swap:')) return swapper.open(c, Number(to.slice(5)))
  if (to === 'cut') return change(d => ({ cards: d.cards.filter(x => !all.includes(x[0])), commanders: d.commanders.filter(x => !all.includes(x)) })), did(`${many} out`)
  if (to === 'pass') return pass(c), did(`${name} passed`)
  if (to === 'boss') return setCommander(c), did(`${name} leads`)
  if (to === 'new') return newTag('New tag', all), did(`${many} with a new tag`)
  if (to === 'maybe') return change(d => ({ cards: d.cards.filter(x => !all.includes(x[0])), maybe: [...d.maybe.filter(x => !all.includes(x)), ...all] })), did(`${many} to maybe`)
  if (to === 'deck') return has(d, c) ? undefined : (add(c), did(`${name} is in`))
  const label = document.querySelector<HTMLElement>(`[data-drop="${to}"]`)?.dataset.name ?? 'the tag'
  all.forEach(x => retag(x, to, t.from))
  did(`${many} moved to ${label}`)
}

/** Draws what is being carried, and the places it can go. */
export function Carry({ places }: { places: [string, string][] }) {
  const [, again] = useReducer((n: number) => n + 1, 0)
  render = again
  const box = useRef<HTMLDivElement>(null)
  const on = now !== null
  useEffect(() => {
    if (!on || !now || now.quiet) return
    const from = now.from
    // It starts where it was picked up and swings a little behind the pointer.
    let [x, y, tilt] = [from ? from.left + from.width / 2 : now.x, from ? from.top + from.height / 2 : now.y, 0]
    let frame = 0
    const touch = finger()
    const step = () => {
      if (!now || !box.current) return
      const vx = (now.x - x) * 0.34
      x += vx
      y += (now.y - y) * 0.34
      tilt += (Math.max(-14, Math.min(14, vx * 0.9)) - tilt) * 0.2
      box.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, ${!touch ? '-38%' : now.y > 220 ? 'calc(-100% - 36px)' : '48px'}) rotate(${tilt}deg)`
      frame = requestAnimationFrame(step)
    }
    step()
    return () => cancelAnimationFrame(frame)
  }, [on])
  if (!now) return null
  const t = now.thing
  const inside = isCard(t) && store.now ? has(store.now, t.card) : false
  return (
    <>
      {isCard(t) && (
        <div className={'places' + (now.quiet ? ' few' : '')}>
          <div>
            {!inside && <span data-drop="deck">Add</span>}
            {!store.now?.maybe.includes(t.card) && <span data-drop="maybe">Maybe</span>}
            <Lead c={t.card} />
            {inside ? <span data-drop="cut">Cut</span> : <span data-drop="pass">Pass</span>}
          </div>
          {/* On a phone, a tag that has a stack on screen needs no second place down here. */}
          {!now.quiet && <div className="small">{places.filter(([id]) => !finger() || !document.querySelector(`.stacks > [data-drop="${id}"]`)).map(([id, name]) => <span key={id} data-drop={id} data-name={name}>{name}</span>)}<span data-drop="new">New tag</span></div>}
        </div>
      )}
      {!now.quiet && <div ref={box} className="carried">{isCard(t) ? <>{now.into && <b className="into">{now.into}</b>}<Picture i={t.card} /></> : <b>{t.name}</b>}</div>}
    </>
  )
}
function Lead({ c }: { c: number }) {
  return useCard(c)?.boss && !store.now?.commanders.includes(c) ? <span data-drop="boss">Lead the deck</span> : null
}

// ---- a whole card beside the pointer, for mice ----
let peekNow: { i: number; x: number; y: number } | null = null
let peekDraw = () => {}
let soon = 0
export const peek = (i: number | null, x = 0, y = 0, wait = 90) => {
  clearTimeout(soon)
  if (i === null) return peekNow && ((peekNow = null), peekDraw())
  soon = setTimeout(() => !now && ((peekNow = { i, x, y }), peekDraw()), peekNow ? 0 : wait) as unknown as number
}
export const peeks = (i: number) => ({
  onPointerEnter: (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    peek(i, r.right > innerWidth - 300 ? r.left - 262 : r.right + 12, r.top + r.height / 2)
  },
  onPointerLeave: () => void peek(null),
})
export function Peek() {
  const [, again] = useReducer((n: number) => n + 1, 0)
  peekDraw = again
  useEffect(() => {
    const off = () => peek(null)
    addEventListener('pointerdown', off, true)
    addEventListener('scroll', off, true)
    return () => (removeEventListener('pointerdown', off, true), removeEventListener('scroll', off, true))
  }, [])
  if (!peekNow) return null
  const h = 250 / (488 / 680)
  return <div className="peek" style={{ left: Math.max(8, Math.min(innerWidth - 258, peekNow.x)), top: Math.max(8, Math.min(innerHeight - h - 8, peekNow.y - h / 2)) }}><Picture i={peekNow.i} big /></div>
}
