import { useEffect, useRef, useState } from 'react'
import { ask, card, need, useCard } from './engine'
import { Lotus, Name, Names, Picture, copy, toast } from './pieces'
import { PickCard } from './Home'
import { plain, rule, saveProven, useStore } from './store'
import type { Analysis, Deck, Verdict } from './types'

const HATE = ['Cursed Totem', 'Null Rod', 'Rest in Peace', "Grafdigger's Cage", 'Torpor Orb', 'Rule of Law', 'Drannith Magistrate', 'Linvala, Keeper of Silence', 'Archon of Emeria', 'Solemnity']
const SAYS: Record<string, string> = {
  proven: 'Proven', possible: 'Your call', wins: 'Wins, but does not loop', not_found: 'Not proven', unsupported: 'The lab cannot read a card', draw: 'Loops without end: a draw',
}
type Result = { cards: number[]; out?: Verdict; known?: boolean }

/** The side of a two-sided card that the rules engine knows it by. */
const face = (i: number) => card(i)!.n.split(' // ')[0]

export function Lab({ deck, a, first, open }: { deck: Deck; a: Analysis; first: number[]; open: (i: number) => void }) {
  const [cards, setCards] = useState<number[]>(first)
  const [picking, setPicking] = useState(false)
  const [results, setResults] = useState<Result[]>([])
  const [state, setState] = useState<{ busy: boolean; say: string }>({ busy: false, say: '' })
  const [hate, setHate] = useState<Record<string, string> | null>(null)
  const worker = useRef<Worker | null>(null)
  useEffect(() => setCards(first), [first])
  useEffect(() => () => worker.current?.terminate(), [])
  const stop = () => {
    worker.current?.terminate()
    worker.current = null
    setState({ busy: false, say: '' })
  }
  const run = (message: object, each: (m: any) => void, done: () => void) => {
    worker.current ??= new Worker(new URL('./lab.worker.ts', import.meta.url), { type: 'module' })
    const w = worker.current
    setState({ busy: true, say: 'Starting the lab' })
    w.onmessage = ({ data }) => {
      if (data.failed) {
        stop()
        // After a crash the engine's memory cannot be trusted, so it starts fresh next time.
        setState({ busy: false, say: navigator.onLine ? `The lab stopped: ${data.failed}` : 'The lab is not on this device yet. Open it once while online.' })
      } else if (data.loading !== undefined) setState({ busy: true, say: data.loading || 'Trying every line of play' })
      else if (data.done) (setState({ busy: false, say: '' }), done())
      else each(data)
    }
    w.onerror = () => (stop(), setState({ busy: false, say: 'The lab ran out of room on this device. It works best on a computer.' }))
    w.postMessage({ base: new URL('./', location.href).href, ...message })
  }
  const request = async (list: number[], budget = 12000, against: string[] = []) => {
    await need([...list, ...deck.commanders])
    const spot = (i: number) => {
      const known = a.combos.find(c => c.cards.length === list.length && list.every(x => c.cards.includes(x)))
      const z = known?.zones[known.cards.indexOf(i)]?.[0]
      return z === 'G' ? { zone: 'graveyard' } : z === 'E' ? { zone: 'exile' } : z === 'H' ? { zone: 'hand' } : {}
    }
    return { cards: list.map(i => ({ name: face(i), ...spot(i) })), commander: deck.commanders[0] !== undefined ? face(deck.commanders[0]) : null, budget, against }
  }
  const test = async () => {
    setHate(null)
    const r = { cards: [...cards] }
    setResults([r])
    const ask = await request(cards, 24000)
    run({ prove: [ask] }, m => setResults([{ ...r, out: m.out }]), () => {})
  }
  const hunt = async (all: boolean, from: number[]) => {
    setHate(null)
    const found = await ask<[number, number, number, boolean][]>('hunt', { deck: plain(deck), cards: from, all, take: 60 })
    const list = found.map(([x, y, , known]): Result => ({ cards: [x, y], known }))
    if (!list.length) return setState({ busy: false, say: 'No two cards here feed each other both ways, so there is nothing to try.' })
    setResults(list)
    const asks = await Promise.all(list.map(r => request(r.cards, 5000)))
    run({ prove: asks }, m => setResults(l => l.map((r, k) => (k === m.k ? { ...r, out: m.out } : r))), () => {})
  }
  const breakIt = async (list: number[]) => {
    setHate({})
    const asks = await Promise.all(HATE.map(h => request(list, 12000, [h])))
    run({ prove: asks }, m => setHate(h => ({ ...h, [HATE[m.k]]: m.out.verdict })), () => {})
  }
  const tried = results.filter(r => r.out)
  const good = tried.filter(r => r.out!.verdict !== 'not_found' && r.out!.verdict !== 'unsupported')
  const alone = results.length === 1 ? results[0] : null
  return (
    <div className="lab">
      <p>Pick cards and the lab plays them out with the full rules, looking for a loop. Or let it hunt.</p>
      <div className="row">
        {cards.map(c => <div key={c}><Picture i={c} onClick={() => open(c)} /><button className="plain" onClick={() => setCards(cards.filter(x => x !== c))}>Take away</button></div>)}
        <button className="card add" onClick={() => setPicking(!picking)}>{picking ? 'Done' : 'Add a card'}</button>
      </div>
      {picking && <PickCard pick={c => (setCards(l => (l.includes(c) ? l : [...l, c])), setPicking(false))} hint="Any card" />}
      <div className="acts">
        <button className="main" disabled={cards.length === 0 || state.busy} onClick={test}>Test these</button>
        {cards.length > 0 && <button disabled={state.busy} onClick={() => hunt(true, cards)}>Hunt partners in every card</button>}
        <button disabled={state.busy} onClick={() => hunt(false, [])}>Hunt in this deck</button>
        {deck.commanders.length > 0 && <button disabled={state.busy} onClick={() => hunt(true, [])}>Hunt in every card in my colours</button>}
        {state.busy && <button onClick={stop}>Stop</button>}
      </div>
      <p role="status" className="wait">{state.busy && <Lotus />}<span>{state.say}{results.length > 1 && ` ${tried.length} of ${results.length} pairs tried, ${good.length} worth a look.`}</span></p>
      {alone?.out && <One r={alone} breakIt={() => breakIt(alone.cards)} busy={state.busy} />}
      {results.length > 1 && good.map(r => <One key={r.cards.join()} r={r} breakIt={() => breakIt(r.cards)} busy={state.busy} />)}
      {results.length > 1 && !state.busy && tried.length > 0 && good.length === 0 && <p>None of these pairs looped. That does not prove they never do.</p>}
      {hate && (
        <section>
          <h3>Trying to stop it</h3>
          <ul>{HATE.map(h => <li key={h}>{h}: {hate[h] === undefined ? 'waiting' : hate[h] === 'proven' ? 'still works' : hate[h] === 'unsupported' ? 'could not test' : 'stops it, as far as the lab can see'}</li>)}</ul>
          <p>Removal: each card on the table can be destroyed in response. Every combo that has to cast a spell can be met with a counterspell.</p>
        </section>
      )}
      <Games deck={deck} run={run} busy={state.busy} />
    </div>
  )
}

function One({ r, breakIt, busy }: { r: Result; breakIt: () => void; busy: boolean }) {
  const o = r.out!
  const { rulings } = useStore()
  const list = r.cards.map(i => useCard(i))
  const key = list.map(c => c?.id).sort().join('+')
  const ruled = rulings[key]
  const words = o.steps.map(s => ({ cast: `Cast ${s.card}`, activate: `Use ${s.card}${s.text ? `: ${s.text}` : ''}`, resolve: 'Let it resolve', land: 'Tap your lands', decline: 'Decline', choose: 'Choose' })[s.does] ?? s.does).map((w, k) => w + (o.steps[k].targets.length ? ` (${[...new Set(o.steps[k].targets)].join(', ')})` : ''))
  const write = () => {
    const names = list.map(c => c!.n)
    return [names.join(' + '), '', 'Result: ' + (o.gains.join(', ') || o.win), 'Start: ' + o.setup, '', 'Steps, then repeat:', ...words.map((w, k) => `${k + 1}. ${w}`), '', `Found with Lotusweft. Checked by repeating the loop in a rules engine.`].join('\n')
  }
  return (
    <article className="combo">
      <h3 className={'v-' + o.verdict}>{ruled !== undefined ? (ruled ? 'You ruled: works' : 'You ruled: does not work') : SAYS[o.verdict]}{r.known && ', and already known'}</h3>
      <p><Names list={r.cards} most={8} />{o.gains.length > 0 && <>. {o.gains.join(', ')}</>}{o.win && `. ${o.win}`}.</p>
      {o.verdict === 'proven' && <p>The lab played it, then repeated it three more times. Starting point: {o.setup.toLowerCase()}.</p>}
      {o.verdict === 'not_found' && <p>{o.tried.toLocaleString()} moves tried without finding a loop. This is not a “no”: the lab misses combos that need long set-ups or other cards.</p>}
      {o.verdict === 'unsupported' && <p>The rules engine does not know {o.problem_cards.join(', ')} yet.</p>}
      {o.verdict === 'possible' && <p>It repeated once and then something changed. You decide; the lab remembers.</p>}
      {words.length > 0 && <details open={o.verdict === 'proven'}><summary>Steps</summary><ol>{words.map((w, k) => <li key={k}>{w}</li>)}</ol></details>}
      <div className="acts">
        {(o.verdict === 'proven' || ruled) && <button className="main" onClick={() => (saveProven({ cards: r.cards, verdict: o.verdict === 'proven' ? 'proven' : 'yours', gains: o.gains, steps: o.steps, setup: o.setup }), toast('Saved with this deck'))}>Save with the deck</button>}
        {o.verdict === 'proven' && <button disabled={busy} onClick={breakIt}>Try to stop it</button>}
        {o.verdict === 'proven' && <button onClick={() => copy(write(), 'Write-up copied')}>Copy a write-up</button>}
        {o.verdict === 'proven' && !r.known && <a className="button" href="https://commanderspellbook.com/submit-a-combo/" target="_blank" rel="noreferrer">Submit it to Commander Spellbook</a>}
        {(o.verdict === 'possible' || o.verdict === 'not_found') && <><button aria-pressed={ruled === true} onClick={() => rule(r.cards, ruled === true ? null : true)}>It works</button><button aria-pressed={ruled === false} onClick={() => rule(r.cards, ruled === false ? null : false)}>It does not</button></>}
      </div>
    </article>
  )
}

type Report = { done: boolean; end: string; turn: number; cast: Record<string, number>; damage: Record<string, number>; stuck_in_hand: string[]; their_life: number; my_life: number; lands: number; missing: string[] }
const ENDS: Record<string, string> = { won: 'won', lost: 'lost', draw: 'drew', turn_limit: 'ran out of turns', stalled: 'stopped early: the computer player got stuck', action_limit: 'stopped early: too many moves' }

function Games({ deck, run, busy }: { deck: Deck; run: (m: object, each: (m: any) => void, done: () => void) => void; busy: boolean }) {
  const [list, setList] = useState<Report[]>([])
  const [now, setNow] = useState<Report | null>(null)
  const play = async () => {
    setList([])
    await need([...deck.commanders, ...deck.cards.map(c => c[0])])
    const main = deck.cards.flatMap(([c, n]) => Array<string>(n).fill(face(c)))
    run({ game: { commander: deck.commanders.map(face), main, other: [], other_commander: [], max_turns: 24 }, games: 5, seed: Math.floor(Math.random() * 1e6) }, m => (m.out ? (setNow(null), setList(l => [...l, m.out])) : setNow(m.now)), () => setNow(null))
  }
  const sum = (k: 'cast' | 'damage') => Object.entries(list.reduce<Record<string, number>>((t, r) => (Object.entries(r[k]).forEach(([n, v]) => (t[n] = (t[n] ?? 0) + v)), t), {})).sort((x, y) => y[1] - x[1])
  const stuck = Object.entries(list.flatMap(r => r.stuck_in_hand).reduce<Record<string, number>>((t, n) => ((t[n] = (t[n] ?? 0) + 1), t), {})).sort((x, y) => y[1] - x[1])
  return (
    <section>
      <h2>Real solo games</h2>
      <p>A basic computer player plays your deck with the full rules against a table that does nothing. It plays badly, so read this as “what can go wrong”, not “how good is it”.</p>
      <button disabled={busy || deck.cards.length < 40} onClick={play}>Play five games</button>
      {now && <p>Game {list.length + 1}, turn {now.turn}. Opponent at {now.their_life}.</p>}
      {list.length > 0 && (
        <>
          <ol>{list.map((r, k) => <li key={k}>{ENDS[r.end] ?? r.end} on turn {r.turn}, with {r.lands} lands</li>)}</ol>
          {sum('damage').length > 0 && <p>Most damage: {sum('damage').slice(0, 5).map(([n, v]) => `${n} (${v})`).join(', ')}</p>}
          {stuck.length > 0 && <p>Still in hand at the end: {stuck.slice(0, 5).map(([n, v]) => `${n} (${v})`).join(', ')}</p>}
          {list[0].missing.length > 0 && <p>Left out because the engine does not know them: {list[0].missing.join(', ')}</p>}
        </>
      )}
    </section>
  )
}
export { Name }
