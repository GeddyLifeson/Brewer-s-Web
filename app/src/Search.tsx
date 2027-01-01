import { useState } from 'react'
import { grab } from './drag'
import { useAsk } from './engine'
import { useCard } from './engine'
import { Picture } from './pieces'
import { has } from './store'
import { mask } from './theme'
import type { Analysis, Deck, Found } from './types'

const TYPES = ['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker', 'land']
const SORTS = [['best', 'Best match'], ['gems', 'Hidden gems first'], ['staples', 'Most played first'], ['cheap', 'Cheapest mana first'], ['new', 'Newest first'], ['name', 'By name']]

/** What matters about a card before you take it is said under its picture, not on it. */
function Hit({ i, deck, a, open }: { i: number; deck: Deck; a: Analysis; open: (i: number) => void }) {
  const c = useCard(i)
  const say = c?.ban ? 'Banned' : has(deck, i) ? 'In the deck' : c && deck.commanders.length && mask(c.c) & ~a.identity ? 'Off colour' : ''
  return <div {...grab({ card: i })}><Picture i={i} onClick={() => open(i)} />{say && <small className={say === 'In the deck' ? '' : 'bad'}>{say}</small>}</div>
}

export function Search({ deck, a, open }: { deck: Deck; a: Analysis; open: (i: number) => void }) {
  const [text, setText] = useState('')
  const [type, setType] = useState('')
  const [cost, setCost] = useState('')
  const [sort, setSort] = useState('best')
  const [legal, setLegal] = useState(true)
  const [take, setTake] = useState(60)
  const full = [text, type && 't:' + type, cost && (cost === '6' ? 'mv>=6' : 'mv=' + cost)].filter(Boolean).join(' ')
  const { out } = useAsk<Found>('search', { text: full, sort, take, within: legal && deck.commanders.length ? a.identity : null }, undefined, !!full)
  const set = <T,>(f: (v: T) => void) => (v: T) => (f(v), setTake(60))
  return (
    <div className="search">
      <div className="controls">
      <input type="search" placeholder="Board wipe that spares my creatures" aria-label="Search every card" value={text} onChange={e => set(setText)(e.target.value)} />
      <div className="chips">{TYPES.map(t => <button key={t} aria-pressed={type === t} onClick={() => set(setType)(type === t ? '' : t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      <div className="chips">
        {['0', '1', '2', '3', '4', '5', '6'].map(c => <button key={c} aria-pressed={cost === c} aria-label={`${c} mana`} onClick={() => set(setCost)(cost === c ? '' : c)}>{c === '6' ? '6+' : c}</button>)}
        {deck.commanders.length > 0 && <button aria-pressed={legal} onClick={() => setLegal(!legal)}>In my colours</button>}
        <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Order">{SORTS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
      </div>
      </div>
      {out?.problems.map(p => <p key={p} className="warn">{p}</p>)}
      {!full && <p className="empty">Say what the card should do, or use Scryfall’s search words, such as <code>t:elf mv&lt;=2 o:draw</code>.</p>}
      {full && out && <p>{out.total} {out.total === 1 ? 'card' : 'cards'}{out.read.length > 0 && <small>. Read as: {out.read.map(r => r.split(' = ')[1]).join(' and ')}</small>}{out.ignored.length > 0 && <small className="bad">. Not understood: {out.ignored.join(', ')}</small>}</p>}
      <div className="grid">{full && out?.cards.map(c => <Hit key={c} i={c} deck={deck} a={a} open={open} />)}</div>
      {full && out && out.total > out.cards.length && <button onClick={() => setTake(take + 120)}>Show more</button>}
    </div>
  )
}
