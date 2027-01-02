import { useEffect, useState } from 'react'
import { plainGain } from './Combos'
import { ask, useAsk, useCard, useStatus } from './engine'
import { Lotus, Name, Names, Mana, Picture, Sheet, WhyLine, toast } from './pieces'
import { add, change, count, cut, has, maybe, own, pairs, pass, plain, setCommander, setCount, undo, useStore } from './store'
import { mask } from './theme'
import type { About, Analysis, Combo, Deck, Idea } from './types'
import { newDeck } from './Home'

/** Set to a card's number to open it at its look-alikes. */
export const like = { now: -1 }
export function CardSheet({ i, deck, a, open, close, lab }: { i: number; deck: Deck; a?: Analysis; open: (i: number) => void; close: () => void; lab: (cards: number[]) => void }) {
  const c = useCard(i)
  const { owned } = useStore()
  const leads = useCard(deck.commanders[0] ?? -1)
  const { out: about } = useAsk<About>('about', i)
  const [back, setBack] = useState(false)
  const [whole, setWhole] = useState(false)
  useEffect(() => (setBack(false), setWhole(false)), [i])
  if (!c) return <Sheet title="Card" close={close}><Lotus /></Sheet>
  const inDeck = has(deck, i)
  const combos = a?.combos.filter(x => [...x.cards, ...x.fills].includes(i) && x.missing.length === 0) ?? []
  const reasons = new Map<string, Set<number>>()
  for (const l of a?.links ?? []) if (l.a === i || l.b === i) (reasons.get(l.label) ?? reasons.set(l.label, new Set()).get(l.label)!).add(l.a === i ? l.b : l.a)
  const alone = inDeck && a?.loners.includes(i)
  return (
    <Sheet title={c.n} close={close} wide>
      <div className="card-sheet">
        <div className="card-big">
          <Picture i={i} big back={back} />
          {c.ib && <button onClick={() => setBack(!back)}>Turn it over</button>}
        </div>
        <div>
          {(c.ban || (a && deck.commanders.length > 0 && !!(mask(c.c) & ~a.identity))) && <p className="warn">{c.ban ? 'Banned in Commander.' : 'Outside your commander’s colours.'}</p>}
          <div className="acts">
            {inDeck ? <button onClick={() => (cut(i), toast(`${c.n} is out`, ['Undo', undo]))}>Cut it</button> : <button className="main" onClick={() => (add(i), toast(`${c.n} is in`, ['Undo', undo]))}>Add to the deck</button>}
            {!inDeck && <button onClick={() => (maybe(i), toast(`${c.n} is a maybe`, ['Undo', undo]))}>Maybe</button>}
            {!inDeck && <button onClick={() => (pass(i), close())}>Pass</button>}
            {c.boss && !deck.commanders.includes(i) && <button onClick={() => setCommander(i)}>Make it the commander</button>}
            {deck.commanders.length === 1 && pairs(leads, c) && <button onClick={() => setCommander(i, true)}>Add as second commander</button>}
            {(/^Basic/.test(c.y) || count(deck, i) > 1 || /any number of cards named|up to (seven|nine) cards/.test(c.x)) && <label>Copies <input type="number" min={0} max={99} value={count(deck, i)} onChange={e => setCount(i, Number(e.target.value))} /></label>}
            <button aria-pressed={owned.has(c.id)} onClick={() => own(c.id, !owned.has(c.id))}>{owned.has(c.id) ? 'You own this' : 'I own this'}</button>
            <button onClick={() => lab([i])}>Hunt combos with it</button>
          </div>
          {(c.f.length ? c.f : [c]).map((f, k) => (
            <div className="words-box" key={k}>
              <p><strong>{f.n}</strong> <Mana cost={f.m} /></p>
              <p>{f.y}{f.p != null && ` ${f.p}/${f.t}`}</p>
              {f.x.split('\n').map((l, j) => <p key={j}>{l}</p>)}
            </div>
          ))}
          <p className="rare">{c.rare}. First printed {c.e.slice(0, 4)}.{c.gc && ' A Game Changer.'}</p>
          <p className="credit">Card picture and data from <a href={`https://scryfall.com/search?q=oracleid%3A${c.id}`} target="_blank" rel="noreferrer">Scryfall</a></p>
          {inDeck && <textarea rows={2} className="note-box" aria-label="Your note on this card" placeholder="Your note on this card" defaultValue={deck.notes[i] ?? ''} key={i} onBlur={e => e.target.value.trim() !== (deck.notes[i] ?? '') && change(d => { const notes = { ...d.notes }; e.target.value.trim() ? (notes[i] = e.target.value.trim()) : delete notes[i]; return { notes } })} />}
          {c.ban && <p className="warn">Banned in Commander.</p>}
          {!c.ban && !inDeck && deck.commanders.length > 0 && a && (mask(c.c) & ~a.identity) !== 0 && <p className="warn">Outside your commander’s colours.</p>}
          {reasons.size > 0 && <section><h3>In this deck</h3>{[...reasons].map(([label, cards]) => <WhyLine key={label} w={{ text: label, cards: [...cards] }} open={open} />)}</section>}
          {alone && <Connect i={i} deck={deck} open={open} />}
          {combos.length > 0 && <section><h3>Combos in this deck</h3>{combos.slice(0, 8).map(x => <ComboCard key={x.i} c={x} open={open} lab={lab} />)}</section>}
          <Jobs i={i} roles={c.roles} a={a} />
        </div>
      </div>
      {about && (
        <>
          {about.similar.length > 0 && <section ref={el => { if (el && like.now === i) (like.now = -1), setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120) }}><h3>More like this</h3><div className="row">{about.similar.map(s => <Picture key={s} i={s} onClick={() => open(s)} />)}</div></section>}
          {about.commanders.length > 0 && (
            <section>
              <h3>Commanders that want it</h3>
              <div className="bosses small">{about.commanders.map(([b, , why]) => <div key={b}><Picture i={b} onClick={() => open(b)} /><p>{[...new Set(why)].slice(0, 2).join('. ')}</p></div>)}</div>
              <button onClick={() => newDeck({ cards: [[i, 1]], liked: [i], commanders: c.boss ? [i] : [] })}>{c.boss ? 'New deck with this commander' : 'New deck around this card'}</button>
            </section>
          )}
          {about.combos.length > 0 && (
            <section>
              <h3>Known combos that break it</h3>
              {about.combos.slice(0, whole ? 12 : 4).map(x => (
                <p key={x.i} className="why"><Names list={x.cards.filter(y => y !== i)} most={5} open={open} />{x.needs.length > 0 && ` and ${x.needs.join(', ').toLowerCase()}`}. {x.gives.slice(0, 2).map(plainGain).join(', ')}. <Source id={x.id} /></p>
              ))}
              {about.combos.length > 4 && !whole && <button className="link" onClick={() => setWhole(true)}>Show more</button>}
            </section>
          )}
          {about.tags.length > 0 && <details><summary>All its tags</summary><p>{about.tags.map(t => t[1]).join(', ')}</p></details>}
        </>
      )}
    </Sheet>
  )
}

export const Source = ({ id }: { id: string }) => <a href={`https://commanderspellbook.com/combo/${id}/`} target="_blank" rel="noreferrer">Commander Spellbook</a>

/** A card that works with nothing gets help: cards that connect it, or cards to take its place. */
function Connect({ i, deck, open }: { i: number; deck: Deck; open: (i: number) => void }) {
  const c = useCard(i)!
  const [list, setList] = useState<number[]>([])
  useEffect(() => {
    let live = true
    const only: Deck = { ...deck, commanders: deck.commanders, cards: [[i, 1]], plan: {} }
    ask<Idea[]>('ideas', { deck: plain(only), sort: 'all', take: 60 }).then(all => live && setList(all.filter(x => x.why.some(w => w.cards.includes(i)) && !has(deck, x.card)).slice(0, 12).map(x => x.card)))
    return () => void (live = false)
  }, [i])
  return (
    <section>
      <h3>It stands alone here</h3>
      {list.length > 0 ? <><p>These would give {c.n.split(' // ')[0]} something to do.</p><div className="row">{list.map(x => <Picture key={x} i={x} onClick={() => open(x)} />)}</div></> : <p>Nothing in your colours connects to it clearly. A card from “More like this” may fit better.</p>}
    </section>
  )
}

function Jobs({ i, roles, a }: { i: number; roles: string[]; a?: Analysis }) {
  if (!a) return null
  const on = (id: string) => a.roles.find(r => r.id === id)?.cards.includes(i) ?? roles.includes(id)
  return (
    <details>
      <summary>Its jobs</summary>
      <div className="chips">
        {a.roles.map(r => <button key={r.id} aria-pressed={on(r.id)} onClick={() => change(d => ({ roles: [...d.roles.filter(x => !(x[0] === i && x[1] === r.id)), [i, r.id, !on(r.id)]] }))}>{r.name}</button>)}
      </div>
    </details>
  )
}

export function ComboCard({ c, open, lab }: { c: Combo; open: (i: number) => void; lab: (cards: number[]) => void }) {
  const [text, setText] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  const all = [...c.cards, ...c.fills]
  const show = () => ask<string[]>('combo-text', c.i).then(setText, () => setError('The steps are not on this device yet. Open them once while online.'))
  return (
    <article className="combo">
      <div className="row">{all.map(i => <Picture key={i} i={i} onClick={() => open(i)} />)}{c.missing.map(i => <Picture key={i} i={i} onClick={() => open(i)} />)}</div>
      <p><strong>{c.gives.map(plainGain).join(', ')}</strong></p>
      {c.missing.length > 0 && <p>You still need <Names list={c.missing} open={open} />.</p>}
      {c.needs.length > 0 && <p>You still need: {c.needs.join(', ').toLowerCase()}.</p>}
      <p>All pieces by turn 5 in {pct(c.odds[0])} of games, turn 7 in {pct(c.odds[1])}, turn 10 in {pct(c.odds[2])}. Cards that find other cards count as pieces.</p>
      {c.stops.length > 0 && <p>Stopped by: {c.stops.join(', ')}.</p>}
      {c.bracket >= 4 && <p>A two-card combo counts as Bracket 4 when it is planned.</p>}
      {text ? (
        <div className="steps">
          {(text[1] || text[2]) && <><h4>Before you start</h4><p>{[text[1], text[2]].filter(Boolean).join('\n')}</p></>}
          {text[0] && <p>Mana needed: <Mana cost={text[0]} /></p>}
          <h4>Steps</h4>
          <ol>{text[3].split('\n').filter(Boolean).map((l, k) => <li key={k}>{l}</li>)}</ol>
          {text[4] && <p>{text[4]}</p>}
        </div>
      ) : error ? <p>{error}</p> : <button onClick={show}>Show the steps</button>}
      <button onClick={() => lab(all)}>Test it in the lab</button>
      <p className="credit">Known combo, from <Source id={c.id} /></p>
    </article>
  )
}
const pct = (x: number) => (x < 0.005 ? 'under 1%' : Math.round(x * 100) + '%')

export function Combos({ a, deck, open, lab, away, setAway }: { a: Analysis; deck: Deck; open: (i: number) => void; lab: (c: number[]) => void; away: boolean; setAway: (v: boolean) => void }) {
  const ready = useStatus().combos
  const list = a.combos.filter(c => away || (!c.missing.length && !c.needs.length))
  const costly = list.filter(c => c.bracket > deck.goal && !c.missing.length && !c.needs.length)
  return (
    <div className="combos">
      <div className="chips controls"><button aria-pressed={!away} onClick={() => setAway(false)}>Complete</button><button aria-pressed={away} onClick={() => setAway(true)}>And one card away</button></div>
      {!ready && <p className="wait"><Lotus />Combos are still loading.</p>}
      {costly.length > 0 && <p>{costly.length} of these {costly.length === 1 ? 'raises' : 'raise'} the deck to Bracket 4 if {costly.length === 1 ? 'it is' : 'they are'} part of the plan. You aim for {deck.goal}. Combos with three or more pieces stay within the rules of Bracket 3.</p>}
      {deck.proven.map(p => (
        <article className="combo" key={p.cards.join()}>
          <div className="row">{p.cards.map(i => <Picture key={i} i={i} onClick={() => open(i)} />)}</div>
          <p><strong>{p.gains.map(plainGain).join(', ') || 'Works'}</strong></p>
          <p>{p.verdict === 'yours' ? 'Your ruling.' : 'Proven in the lab.'} <button className="link" onClick={() => change(d => ({ proven: d.proven.filter(x => x !== p) }))}>Forget it</button></p>
        </article>
      ))}
      {ready && list.length === 0 && deck.proven.length === 0 && <p className="empty">No known combo is complete in this deck. Look at the ones a card away, or hunt for new ones in the lab.</p>}
      {list.slice(0, 40).map(c => <ComboCard key={c.i} c={c} open={open} lab={lab} />)}
    </div>
  )
}

export const identityOf = (c?: { c: string }) => mask(c?.c ?? '')
export { Name }
