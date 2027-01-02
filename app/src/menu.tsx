import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { buzz, sound } from './feel'
import { like } from './CardSheet'
import { card, useCard } from './engine'
import { toast } from './pieces'
import { change, has, newTag, own, pairs, pass, retag, setCommander, store, undo } from './store'

let now: { cards: number[]; x: number; y: number; from?: string } | null = null
let render = () => {}
export function openMenu(cards: number[], x: number, y: number, from?: string) {
  now = { cards, x, y, from }
  buzz()
  sound('tap')
  render()
}
const shut = () => ((now = null), render())

// Right-click works on anything that stands for a card.
document.addEventListener('contextmenu', e => {
  const el = (e.target as HTMLElement).closest?.<HTMLElement>('[data-card]')
  if (!el || matchMedia('(pointer: coarse)').matches || !store.now) return
  e.preventDefault()
  openMenu([Number(el.dataset.card)], e.clientX, e.clientY, el.dataset.from)
})

/** What you can do with a card, or with several at once. */
export function Menu({ open, lab, tags }: { open: (i: number) => void; lab: (cards: number[]) => void; tags: [string, string][] }) {
  const [, again] = useReducer((n: number) => n + 1, 0)
  render = again
  const box = useRef<HTMLDivElement>(null)
  const [tagging, setTagging] = useState(false)
  const [naming, setNaming] = useState(false)
  const first = useCard(now?.cards[0] ?? -1)
  useEffect(() => (setTagging(false), setNaming(false)), [now])
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !now) return
    el.style.left = Math.max(8, Math.min(now.x, innerWidth - el.offsetWidth - 8)) + 'px'
    el.style.top = Math.max(8, Math.min(now.y, innerHeight - el.offsetHeight - 8)) + 'px'
    el.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true })
  }, [now, tagging, naming, first])
  useEffect(() => {
    if (!now) return
    const off = (e: Event) => (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as globalThis.Node)) && shut()
    const arrows = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      e.stopPropagation()
      const all = [...(box.current?.querySelectorAll('button') ?? [])]
      const k = all.indexOf(document.activeElement as HTMLButtonElement)
      all[(k + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus()
    }
    addEventListener('pointerdown', off, true)
    addEventListener('keydown', off)
    addEventListener('keydown', arrows, true)
    return () => (removeEventListener('pointerdown', off, true), removeEventListener('keydown', off), removeEventListener('keydown', arrows, true))
  })
  const d = store.now
  if (!now || !d) return null
  const { cards, from } = now
  const one = cards.length === 1 ? cards[0] : null
  const name = one !== null ? (first?.n.split(' // ')[0] ?? 'Card') : `${cards.length} cards`
  const inside = cards.every(c => has(d, c))
  const act = (text: string, f: () => void) => () => (shut(), f(), toast(text, ['Undo', undo]))
  const go = (f: () => void) => () => (shut(), f())
  const keys = cards.map(String)
  const locked = keys.every(k => d.locks.includes(k))
  return (
    <div ref={box} className="menu" role="menu">
      <b>{name}</b>
      {naming ? (
        <form onSubmit={e => {
          e.preventDefault()
          const tag = (new FormData(e.currentTarget).get('tag') as string).trim()
          if (tag) act(`${name} tagged ${tag}`, () => newTag(tag, cards))()
        }}>
          <input name="tag" aria-label="Name of the new tag" placeholder="Name the tag" maxLength={40} autoComplete="off" onKeyDown={e => e.key !== 'Escape' && e.stopPropagation()} />
          <button>Make the tag</button>
        </form>
      ) : tagging ? (
        <>
          <button onClick={() => setNaming(true)}>New tag</button>
          {tags.map(([id, n]) => <button key={id} onClick={act(`${name} tagged ${n}`, () => cards.forEach(c => retag(c, id)))}>{n}</button>)}
        </>
      ) : (
        <>
          {one !== null && <button onClick={go(() => open(one))}>Open the card</button>}
          {!inside && <button onClick={act(`${name} in`, () => change(d => ({ cards: [...d.cards, ...cards.filter(c => !has(d, c)).map(c => [c, 1] as [number, number])], liked: [...d.liked.filter(c => !cards.includes(c)), ...cards], maybe: d.maybe.filter(c => !cards.includes(c)), passed: d.passed.filter(c => !cards.includes(c)) })))}>Add to the deck</button>}
          {inside && <button onClick={act(`${name} out`, () => change(d => ({ cards: d.cards.filter(c => !cards.includes(c[0])), commanders: d.commanders.filter(c => !cards.includes(c)) })))}>Cut</button>}
          <button onClick={act(`${name} to maybe`, () => change(d => ({ cards: d.cards.filter(c => !cards.includes(c[0])), maybe: [...d.maybe.filter(c => !cards.includes(c)), ...cards] })))}>Move to maybe</button>
          {!inside && one !== null && <button onClick={act(`${name} passed`, () => pass(one))}>Pass</button>}
          <button onClick={() => setTagging(true)}>Tag it</button>
          {from && /^(role|tag):/.test(from) && one !== null && <button onClick={act('Tag removed', () => retag(one, 'none:', from))}>Take out of this stack</button>}
          {inside && <button onClick={act(locked ? 'Unlocked' : 'Locked in place', () => change(d => ({ locks: locked ? d.locks.filter(k => !keys.includes(k)) : [...new Set([...d.locks, ...keys])] })))}>{locked ? 'Unlock in the web' : 'Lock in place'}</button>}
          {one !== null && first?.boss && !d.commanders.includes(one) && <button onClick={act(`${name} leads`, () => setCommander(one))}>Make it the commander</button>}
          {one !== null && first && d.commanders.length === 1 && pairs(card(d.commanders[0]), first) && <button onClick={act(`${name} leads too`, () => setCommander(one, true))}>Add as second commander</button>}
          {one !== null && first && <button onClick={go(() => void own(first.id, !store.owned.has(first.id)))}>{store.owned.has(first.id) ? 'I don’t own this' : 'I own this'}</button>}
          {one !== null && <button onClick={go(() => ((like.now = one), open(one)))}>More like this</button>}
          <button onClick={go(() => lab(cards))}>{one !== null ? 'Hunt combos with it' : 'Test them in the lab'}</button>
        </>
      )}
    </div>
  )
}
