import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const touch = matchMedia('(pointer: coarse)').matches
const STEPS: [string, string, string][] = [
  ['web', 'This is your deck', touch ? 'Cards that work together are joined. Drag one to move it, tap it to light up its links, hold it for a menu.' : 'Cards that work together are joined. Drag one to move it, click it to light up its links, right-click it for a menu.'],
  ['ideas', 'Ideas that fit', touch ? 'Swipe right to add a card, left to pass, up for maybe. They get better as you choose.' : 'Add or pass with the buttons or the arrow keys, or drag a card straight into the web.'],
  ['cards', 'Your stacks', 'Cards sit in a stack for every job they do. Drag a card to another stack, or make a tag of your own.'],
  ['numbers', 'How it plays', 'Bracket, speed, mana and ways to win, always up to date' + (touch ? ', under More' : '') + '. Correct the plan if the guess is wrong.'],
  ['play', 'Playtest it', 'Play a real game with this deck against the computer, or let the bots play a stack of games for you.'],
  ['more', 'Combos and the lab', 'See known combos step by step, or let the lab hunt for new ones with the real rules.'],
]

/** Six stops, once. Each points at the thing it is about. */
export function Tour() {
  const [at, setAt] = useState(() => (localStorage.getItem('toured') ? -1 : 0))
  const box = useRef<HTMLDivElement>(null)
  const end = () => (localStorage.setItem('toured', '1'), setAt(-1))
  useLayoutEffect(() => {
    const el = box.current
    if (at < 0 || !el) return
    const t = document.querySelector(`[data-tour="${STEPS[at][0]}"]`)?.getBoundingClientRect()
    const [w, h] = [el.offsetWidth, el.offsetHeight]
    const x = t ? t.left + t.width / 2 - w / 2 : (innerWidth - w) / 2
    const big = !t || t.height > innerHeight * 0.4
    const y = big ? (innerHeight - h) / 2 : t.top > innerHeight / 2 ? t.top - h - 14 : t.bottom + 14
    el.style.transform = `translate(${Math.max(10, Math.min(innerWidth - w - 10, x))}px, ${Math.max(10, Math.min(innerHeight - h - 10, y))}px)`
    document.querySelectorAll('.toured').forEach(e => e.classList.remove('toured'))
    if (!big) document.querySelector(`[data-tour="${STEPS[at][0]}"]`)?.classList.add('toured')
    return () => document.querySelectorAll('.toured').forEach(e => e.classList.remove('toured'))
  }, [at])
  if (at < 0) return null
  const [, title, text] = STEPS[at]
  return (
    <div ref={box} className="bubble tour" role="dialog" aria-label={title}>
      <h3>{title}</h3>
      <p>{text}</p>
      <div className="acts">
        <button className="main" autoFocus onClick={() => (at + 1 < STEPS.length ? setAt(at + 1) : end())}>{at + 1 < STEPS.length ? 'Next' : 'Start brewing'}</button>
        {at + 1 < STEPS.length && <button className="plain" onClick={end}>Skip</button>}
        <small>{at + 1} of {STEPS.length}</small>
      </div>
    </div>
  )
}

/** One short tip the first time it is useful, never again. */
export function Hint({ id, when, children }: { id: string; when: boolean; children: React.ReactNode }) {
  const seen = () => (localStorage.getItem('hints') ?? '').split(',').includes(id)
  const [on, setOn] = useState(false)
  const done = () => (localStorage.setItem('hints', (localStorage.getItem('hints') ?? '') + ',' + id), setOn(false))
  useEffect(() => {
    if (when && !seen() && localStorage.getItem('toured') && !document.querySelector('.hint')) setOn(true)
    // Moving on means it was read.
    if (!when && on) done()
  }, [when])
  if (!on) return null
  return <p className="bubble hint">{children} <button className="link" onClick={done}>Got it</button></p>
}
