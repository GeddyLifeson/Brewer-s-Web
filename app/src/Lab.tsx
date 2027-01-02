import { useEffect, useRef, useState } from 'react'
import { plainGain } from './Combos'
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
      <p role="status" className="wait">{state.busy && <Lotus />}<span>{state.say}{results.length > 1 && ` ${tried.length} of ${results.length} tested, ${good.length} worth a look.`}</span></p>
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
    return [names.join(' + '), '', 'Result: ' + (o.gains.map(plainGain).join(', ') || o.win), 'Start: ' + o.setup, '', 'Steps, then repeat:', ...words.map((w, k) => `${k + 1}. ${w}`), '', `Found with Lotusweft. Checked by repeating the loop in a rules engine.`].join('\n')
  }
  return (
    <article className="combo">
      <h3 className={'v-' + o.verdict}>{ruled !== undefined ? (ruled ? 'You ruled: works' : 'You ruled: does not work') : r.known && o.verdict === 'not_found' ? 'A known combo the lab could not replay' : <>{SAYS[o.verdict]}{r.known && ', and already known'}</>}</h3>
      <p><Names list={r.cards} most={8} />{o.gains.length > 0 && <>. {o.gains.map(plainGain).join(', ')}</>}{o.win && `. ${o.win}`}.</p>
      {o.verdict === 'proven' && <p>The lab played it, then repeated it three more times. Starting point: {o.setup.toLowerCase()}.</p>}
      {o.verdict === 'not_found' && r.known && <p>Commander Spellbook lists it as working. The lab tried {o.tried.toLocaleString()} moves and did not find the loop by itself.</p>}
      {o.verdict === 'not_found' && !r.known && <p>{o.tried.toLocaleString()} moves tried without finding a loop. This is not a “no”: the lab misses combos that need long set-ups or other cards.</p>}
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

export { Name }
