import { useState } from 'react'
import { ask, useAsk } from './engine'
import { Name, Names, inTen, percent, toast } from './pieces'
import { change, plain, undo } from './store'
import { COLORS } from './theme'
import type { Analysis, Deck, Practice } from './types'
import type { Engines } from './Home'

const GOALS = ['', 'Exhibition', 'Battlecruiser', 'Clash', 'High-Power', 'Unlimited']

export function Numbers({ deck, a, open }: { deck: Deck; a: Analysis; open: (i: number) => void }) {
  return (
    <div className="numbers">
      <Plan deck={deck} a={a} />
      <BracketPart deck={deck} a={a} open={open} />
      <Curve a={a} />
      <Lands deck={deck} a={a} open={open} />
      <Jobs deck={deck} a={a} />
      <Tests deck={deck} a={a} open={open} />
      <section className="part">
        <h2>Ways to win</h2>
        {a.routes.length === 0 && <p>No clear way to win yet. Combos, big finishers and steady damage all count.</p>}
        {a.routes.map(r => <p key={r.name}><strong>{r.name}</strong>. {r.note} <Names list={r.cards} most={5} open={open} />{r.needs_commander && <small> Needs your commander.</small>}</p>)}
      </section>
    </div>
  )
}

function Plan({ deck, a }: { deck: Deck; a: Analysis }) {
  const { out } = useAsk<Engines>('engines', null)
  const plan: [string, string, number][] = a.plan.filter(p => p.weight >= 0.2).slice(0, 8).map(p => [p.key, p.name, p.weight])
  const set = (key: string, w: number) => change(d => {
    const now = Object.keys(d.plan).length ? { ...d.plan } : Object.fromEntries(plan.map(p => [p[0], p[2]]))
    w > 0 ? (now[key] = w) : delete now[key]
    return { plan: now }
  })
  return (
    <section className="part">
      <h2>Your plan</h2>
      <p>{a.guessed ? 'Guessed from your cards. Correct it and everything follows: ideas, cuts and the score.' : 'Set by you.'} {!a.guessed && <button className="link" onClick={() => change(() => ({ plan: {} }))}>Guess again</button>}</p>
      <ul className="bars">
        {plan.map(([key, name, w]) => (
          <li key={key}><span>{name}</span><input type="range" min={0} max={1} step={0.1} value={w} aria-label={`How much ${name} matters`} onChange={e => set(key, Number(e.target.value))} /><button className="plain" aria-label={`Remove ${name}`} onClick={() => set(key, 0)}>Remove</button></li>
        ))}
      </ul>
      <select value="" aria-label="Add to the plan" onChange={e => e.target.value && set(e.target.value, 0.8)}>
        <option value="">Add to the plan</option>
        {out?.engines.filter(e => !plan.some(p => p[0] === e[0])).map(e => <option key={e[0]} value={e[0]}>{e[1]}</option>)}
        {out?.kinds.filter(k => !plan.some(p => p[0] === k)).map(k => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
      </select>
      <p className="score"><strong>{a.score}</strong> out of 100 against this plan</p>
      <ul className="bars">{a.score_parts.map(([n, v]) => <li key={n}><span>{n}</span><Bar v={v / 100} /><b>{v}</b></li>)}</ul>
      {deck.never.filter(n => !n.startsWith('-(')).map(n => <p key={n}>Left out of ideas: <code>{n}</code> <button className="link" onClick={() => change(d => ({ never: d.never.filter(x => x !== n) }))}>Allow again</button></p>)}
    </section>
  )
}

const Bar = ({ v, mark }: { v: number; mark?: number }) => (
  <span className="bar" aria-hidden="true"><i style={{ width: percent(Math.min(1, v)) }} />{mark !== undefined && <u style={{ left: percent(Math.min(1, mark)) }} />}</span>
)

function BracketPart({ deck, a, open }: { deck: Deck; a: Analysis; open: (i: number) => void }) {
  const b = a.bracket
  return (
    <section className="part">
      <h2>Bracket {b.rules}, {b.name}</h2>
      <p>{b.plays === b.rules ? 'It plays like one too.' : b.plays > b.rules ? `It plays faster than that, closer to Bracket ${b.plays} (${b.plays_name}).` : `It plays slower, closer to Bracket ${b.plays} (${b.plays_name}).`}</p>
      <label>You aim for <select value={deck.goal} onChange={e => change(() => ({ goal: Number(e.target.value) }))}>{[1, 2, 3, 4, 5].map(g => <option key={g} value={g}>{g}, {GOALS[g]}</option>)}</select></label>
      {b.rules > deck.goal && <p className="warn">Over your aim. What raises it:</p>}
      {b.reasons.map((r, k) => <p key={k}>{r.text} <Names list={r.cards} most={6} open={open} /></p>)}
      {b.reasons.length === 0 && <p>No Game Changers, no planned two-card combos, no mass land denial.</p>}
      <p className="credit">Rules as of {b.checked}. <a href={b.source} target="_blank" rel="noreferrer">Wizards’ article</a>. The next update is expected {b.next_check}.</p>
    </section>
  )
}

function Curve({ a }: { a: Analysis }) {
  const top = Math.max(...a.mana.curve, 1)
  return (
    <section className="part">
      <h2>Curve</h2>
      <div className="curve" role="img" aria-label={a.mana.curve.map((n, i) => `${n} cards cost ${i}`).join(', ')}>
        {a.mana.curve.map((n, i) => <div key={i} title={`${n} ${n === 1 ? 'card costs' : 'cards cost'} ${i === 7 ? '7 or more' : i}`}><b>{n || ''}</b><i style={{ height: `${(n / top) * 100}%` }} /><span>{i === 7 ? '7+' : i}</span></div>)}
      </div>
      <p>Average cost {a.mana.average.toFixed(2)}</p>
    </section>
  )
}

function Lands({ deck, a, open }: { deck: Deck; a: Analysis; open: (i: number) => void }) {
  const m = a.mana
  const [all, setAll] = useState(false)
  const [base, setBase] = useState<[number, number, string][] | null>(null)
  const use = () => {
    const land = new Set(a.roles.find(r => r.id === 'land')!.cards)
    change(d => ({ cards: [...d.cards.filter(c => !land.has(c[0])), ...base!.map(b => [b[0], b[1]] as [number, number])] }))
    toast('New lands are in', ['Undo', undo])
    setBase(null)
  }
  return (
    <section className="part">
      <h2>Mana</h2>
      <p>{m.lands} lands. About {m.target_lands} suits this curve. Three lands on turn 3: {inTen(m.three_by_three)} games. Four on turn 4: {inTen(m.four_by_four)}.</p>
      {m.lands < m.target_lands - 2 && <p className="warn">That is low for this curve. With {m.target_lands} lands these odds go up.</p>}
      <table>
        <thead><tr><th>Colour</th><th>Wanted</th><th>Lands</th><th>Other</th><th>Aim for</th></tr></thead>
        <tbody>{COLORS.map((c, i) => m.wanted[i] > 0 && <tr key={c}><th scope="row">{c}</th><td>{m.wanted[i]}</td><td>{m.land_sources[i]}</td><td>{m.other_sources[i]}</td><td>{m.target_sources[i]}</td></tr>)}</tbody>
      </table>
      {m.hard.length > 0 && <h3>Hard to cast on time</h3>}
      {m.hard.slice(0, all ? 99 : 5).map(h => <p key={h.card}><button className="link" onClick={() => open(h.card)}><Name i={h.card} /></button>: {inTen(h.chance)}. Needs {h.wants} {COLORS[h.color].toLowerCase()} sources, you have {h.have}.</p>)}
      {m.hard.length > 5 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${m.hard.length}`}</button>}
      {deck.commanders.length > 0 && !base && <p><button onClick={() => ask<[number, number, string][]>('manabase', plain(deck)).then(setBase)}>Propose all the lands</button></p>}
      {base && (
        <>
          <h3>Proposed lands</h3>
          <table><tbody>{base.map(([c, n, why]) => <tr key={c}><td>{n}</td><th scope="row"><button className="link" onClick={() => open(c)}><Name i={c} /></button></th><td>{why}</td></tr>)}</tbody></table>
          <div className="acts"><button className="main" onClick={use}>Use these {base.reduce((n, b) => n + b[1], 0)} lands</button><button onClick={() => setBase(null)}>No thanks</button></div>
        </>
      )}
    </section>
  )
}

function Jobs({ deck, a }: { deck: Deck; a: Analysis }) {
  return (
    <section className="part">
      <h2>Jobs</h2>
      <p>Each bar fills up to the line, which marks how many this deck wants. Change any number.</p>
      <ul className="bars jobs">
        {a.roles.map(r => {
          const top = Math.max(r.have, r.target, 1) * 1.15
          return (
            <li key={r.id}>
              <span>{r.name}</span><Bar v={r.have / top} mark={r.target ? r.target / top : undefined} /><b>{r.have}</b>
              <input type="number" min={0} max={60} value={r.target} aria-label={`Wanted ${r.name}`} onChange={e => change(d => ({ targets: { ...d.targets, [r.id]: Number(e.target.value) } }))} />
            </li>
          )
        })}
      </ul>
      {Object.keys(deck.targets).length > 0 && <button className="link" onClick={() => change(() => ({ targets: {} }))}>Use the usual numbers</button>}
    </section>
  )
}

function Tests({ deck, a, open }: { deck: Deck; a: Analysis; open: (i: number) => void }) {
  const [p, q] = [a.practice, a.alone]
  const last = p.by_turn.length
  const both = deck.commanders.length > 0
  const line = (x: Practice) => x.by_turn.map((v, i) => `${i ? 'L' : 'M'}${30 + (i / (last - 1)) * 300},${130 - v * 110}`).join('')
  const [turn, setTurn] = useState<number | null>(null)
  if (a.size < 60) return <section className="part"><h2>Speed</h2><p>Add at least 60 cards to run quick tests.</p></section>
  return (
    <section className="part">
      <h2>Speed</h2>
      <p>Played alone {p.games} times with simple rules, it wins on turn {p.win_turn?.toFixed(0) ?? 'after 15'} on average{both && <>, or turn {q.win_turn?.toFixed(0) ?? 'after 15'} without the commander</>}. Nobody fights back in these tests, so real games take longer.</p>
      <svg viewBox="0 0 340 160" className="chart" role="img" aria-label={`Share of games won by each turn, with${both ? ' and without' : ''} the commander`}
        onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(); setTurn(Math.max(0, Math.min(last - 1, Math.round((((e.clientX - r.left) / r.width) * 340 - 30) / 300 * (last - 1))))) }} onPointerLeave={() => setTurn(null)}>
        {[0, 0.5, 1].map(v => <g key={v}><line x1="30" x2="330" y1={130 - v * 110} y2={130 - v * 110} className="grid-line" /><text x="25" y={134 - v * 110} textAnchor="end">{v * 100}%</text></g>)}
        {p.by_turn.map((_, i) => (i + 1) % 3 === 0 && <text key={i} x={30 + (i / (last - 1)) * 300} y="148" textAnchor="middle">{i + 1}</text>)}
        {both && <path d={line(q)} className="line two" />}
        <path d={line(p)} className="line one" />
        {turn !== null && <><line x1={30 + (turn / (last - 1)) * 300} x2={30 + (turn / (last - 1)) * 300} y1="20" y2="130" className="cross" /></>}
      </svg>
      <p className="legend"><span className="one"><i aria-hidden="true" />With the commander</span>{both && <span className="two"><i aria-hidden="true" />Without</span>}<span>{turn !== null ? `By turn ${turn + 1}: ${percent(p.by_turn[turn])}${both ? ` and ${percent(q.by_turn[turn])}` : ''}` : 'Games won by turn'}</span></p>
      <h3>What goes wrong</h3>
      <p>Short on lands in {percent(p.short_on_lands)} of games, too many in {percent(p.flooded)}. First hand sent back in {percent(p.mulligans)}.</p>
      {p.stuck.length > 0 && <p>Most often stuck in hand: {p.stuck.slice(0, 4).map(([c, v], k) => <span key={c}>{k > 0 && ', '}<button className="link" onClick={() => open(c)}><Name i={c} /></button> ({percent(v)})</span>)}</p>}
      {p.best.length > 0 && <p>Games go best with: <Names list={p.best.slice(0, 5).map(b => b[0])} most={5} open={open} /></p>}
    </section>
  )
}
