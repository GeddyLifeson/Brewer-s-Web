import { program } from './program'
import { useEffect, useState } from 'react'
import { Bench, type Seated } from './Bench'
import { card, need, useAsk } from './engine'
import { sound } from './feel'
import { Picture, Sheet, toast } from './pieces'
import { useStore } from './store'
import type { Analysis, Deck } from './types'

type Precon = { n: string; s: string; e: string; b: number[]; c: [number, number][] }
type Foe = { from: 'any' | 'precon' | 'mine'; key: string; level: string }
// phase's higher levels did not win more often than Medium when we measured them, so they are not offered.
const LEVELS = [['Easy', 'Relaxed'], ['Medium', 'Steady']]
const fresh: Foe = { from: 'any', key: '', level: 'Medium' }
const remembered = (): Foe[] => {
  try {
    const l = JSON.parse(localStorage.getItem('foes') ?? '') as Foe[]
    return l.length ? l.slice(0, 3).map(f => ({ ...f, level: LEVELS.some(([v]) => v === f.level) ? f.level : 'Medium' })) : [fresh]
  } catch { return [fresh] }
}
const seat = (name: string, commanders: number[], cards: [number, number][]): Seated => ({ name, commander: commanders.map(c => card(c)!.n), main: cards.filter(c => !commanders.includes(c[0])).map(([c, n]) => [card(c)!.n, n]) })

/** Sit down with this deck against one to three computer players. */
export function Play({ deck, a }: { deck: Deck; a: Analysis }) {
  const { decks } = useStore()
  const { out } = useAsk<Precon[]>('precons', null)
  const [foes, setFoes] = useState(remembered)
  const [picking, setPicking] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  // Left behind by the table when it could not start a game.
  const [said] = useState(() => localStorage.getItem('table-said'))
  useEffect(() => localStorage.removeItem('table-said'), [])
  const boxes = (out ?? []).filter(p => p.c.length > 30 && !/Collector.s Edition$/.test(p.n))
  const ready = decks.filter(d => d.id !== deck.id && d.commanders.length > 0 && d.cards.reduce((n, c) => n + c[1], d.commanders.length) >= 90)
  useEffect(() => localStorage.setItem('foes', JSON.stringify(foes)), [foes])
  const set = (k: number, f: Partial<Foe>) => setFoes(l => l.map((x, i) => (i === k ? { ...x, ...f } : x)))
  const who = (f: Foe) => (f.from === 'precon' ? boxes.find(p => p.n + p.s === f.key) : f.from === 'mine' ? ready.find(d => d.id === f.key) : undefined)
  const face = (f: Foe) => {
    const w = who(f)
    return w ? ('b' in w ? w.b[0] : w.commanders[0]) : null
  }
  const title = (f: Foe) => {
    const w = who(f)
    return w ? ('b' in w ? w.n : w.name || card(w.commanders[0])?.n.split(',')[0] || 'Your deck') : 'A surprise precon'
  }
  useEffect(() => void need(foes.map(face).filter(x => x !== null)), [foes, out])
  const short = 100 - a.size
  /** Everybody's cards by name, with surprise opponents drawn now. */
  const table = async () => {
    const used = new Set(foes.map(f => f.key))
    const chosen = foes.map(f => {
      const w = who(f) ?? boxes.filter(p => !used.has(p.n + p.s)).sort(() => Math.random() - 0.5)[0]
      if (!w) throw new Error('The precon list is not on this device yet.')
      if ('b' in w) used.add(w.n + w.s)
      return { w, level: f.level }
    })
    await need([...deck.commanders, ...deck.cards.map(c => c[0]), ...chosen.flatMap(({ w }) => ('b' in w ? [...w.b, ...w.c.map(c => c[0])] : [...w.commanders, ...w.cards.map(c => c[0])]))])
    return [
      seat(deck.name || card(deck.commanders[0])!.n.split(',')[0], deck.commanders, deck.cards),
      ...chosen.map(({ w, level }) => ({ ...('b' in w ? seat(w.n, w.b, w.c) : seat(w.name || card(w.commanders[0])!.n.split(',')[0], w.commanders, w.cards)), level })),
    ]
  }
  const room = new URL('./play/' + (location.protocol === 'app:' ? 'index.html' : ''), location.href.split('#')[0]).href
  // A game that was left before its end waits here.
  const [left] = useState(() => {
    try { return JSON.parse(localStorage.getItem('table') ?? '').deck === deck.id ? localStorage.getItem('table-game') : null } catch { return null }
  })
  const deal = async () => {
    setBusy(true)
    try {
      localStorage.setItem('table', JSON.stringify({ id: crypto.randomUUID(), deck: deck.id, seats: await table() }))
      sound('start')
      setTimeout(() => location.assign(room), 350)
    } catch (e) {
      setBusy(false)
      toast((e as Error).message)
    }
  }
  return (
    <div className="play">
      <h2>Playtest this deck</h2>
      <p>Choose who you play against, then deal. You play a real game with the full rules. To only see results, let the bots test it further down.</p>
      {said && <p className="note" role="alert">The last game could not start: {said}</p>}
      {left && <p className="note">Your last game is still on the table. <button onClick={() => (sound('start'), location.assign(room + left))}>Back to the game</button></p>}
      <ul className="foes">
        {foes.map((f, k) => {
          const c = face(f)
          return (
            <li key={k}>
              <button className="foe-pick" onClick={() => setPicking(k)} aria-label={`Opponent ${k + 1}: ${title(f)}. Change`}>{c !== null ? <Picture i={c} /> : <span className="card mystery" aria-hidden="true"><svg viewBox="-50 -70 100 140"><circle r="26" /><ellipse rx="44" ry="11" transform="rotate(-18)" /><path d="M-9-9C-9-20 10-20 10-8 10 0 0 0 0 9M0 16v1" /></svg></span>}<strong>{title(f)}</strong></button>
              <select aria-label={`How opponent ${k + 1} plays`} value={f.level} onChange={e => set(k, { level: e.target.value })}>{LEVELS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
              {foes.length > 1 && <button className="plain" onClick={() => setFoes(l => l.filter((_, i) => i !== k))}>Remove</button>}
            </li>
          )
        })}
        {foes.length < 3 && <li><button className="card add" onClick={() => setFoes(l => [...l, fresh])}>Add an opponent</button></li>}
      </ul>
      {short > 0 && a.size >= 40 && <p className="note">This deck is {short} {short === 1 ? 'card' : 'cards'} short of 100. Basic lands fill the gap for this game.</p>}
      {short < 0 && <p className="note">This deck is {-short} over 100. Cut {short === -1 ? 'one' : 'those'} first.</p>}
      <div className="acts"><button className="main" disabled={busy || !deck.commanders.length || a.size < 40 || short < 0} onClick={deal}>{busy ? 'Shuffling' : 'Deal the cards'}</button></div>
      {!deck.commanders.length ? <p>Pick a commander first.</p> : a.size < 40 && <p>Add at least 40 cards first.</p>}
      <p><small>A steady player thinks ahead and has to guess what you hold. One on one, it wins about two games in three against a relaxed one. With three or four players, it now puts its cards and mana to use instead of saving them.</small></p>
      {!program && <p><small>The first game fetches about 45 MB, and works best on a computer.</small></p>}
      <Bench seats={table} ready={deck.commanders.length > 0 && a.size >= 40} />
      {picking !== null && <Foes boxes={boxes} mine={ready} close={() => setPicking(null)} pick={f => (set(picking, f), setPicking(null))} />}
    </div>
  )
}

function Foes({ boxes, mine, pick, close }: { boxes: Precon[]; mine: Deck[]; pick: (f: Partial<Foe>) => void; close: () => void }) {
  const [text, setText] = useState('')
  const like = (s: string) => s.toLowerCase().includes(text.toLowerCase())
  const list = boxes.filter(p => like(p.n + ' ' + p.e)).sort((x, y) => (y.e > x.e ? 1 : -1)).slice(0, 48)
  const own = mine.filter(d => like(d.name || card(d.commanders[0])?.n || ''))
  useEffect(() => void need(own.map(d => d.commanders[0])), [own.length])
  return (
    <Sheet title="Who sits here?" close={close} wide>
      <div className="acts"><button className="main" onClick={() => pick({ from: 'any', key: '' })}>Surprise me</button></div>
      <input type="search" placeholder="Precon name, year, or your deck" aria-label="Find a deck" value={text} onChange={e => setText(e.target.value)} />
      {own.length > 0 && <><h3>Your decks</h3><div className="bosses">{own.map(d => <div key={d.id}><Picture i={d.commanders[0]} onClick={() => pick({ from: 'mine', key: d.id })} /><p><strong>{d.name || card(d.commanders[0])?.n}</strong></p></div>)}</div></>}
      <h3>Precons</h3>
      <div className="bosses">{list.map(p => <div key={p.n + p.s}><Picture i={p.b[0]} onClick={() => pick({ from: 'precon', key: p.n + p.s })} /><p><strong>{p.n}</strong> {p.e.slice(0, 4)}</p></div>)}</div>
    </Sheet>
  )
}
