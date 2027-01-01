import { useEffect, useState } from 'react'
import { ask } from './engine'
import { Name, Picture, Strip } from './pieces'
import { plain, size } from './store'
import type { Analysis, Deck, Hand } from './types'
import { useCard } from './engine'

/** Look at a hand, decide, then see what the numbers say. */
export function Hands({ deck, a, open }: { deck: Deck; a: Analysis; open: (i: number) => void }) {
  const [hand, setHand] = useState<Hand | null>(null)
  const [down, setDown] = useState(0)
  const [said, setSaid] = useState<boolean | null>(null)
  const [drawn, setDrawn] = useState(0)
  const [table, setTable] = useState<number[]>([])
  const [setting, setSetting] = useState(false)
  const [score, setScore] = useState([0, 0])
  const deal = async (d: number, seed = Math.floor(Math.random() * 2 ** 31)) => {
    setDown(d)
    setSaid(null)
    setDrawn(0)
    setHand(await ask<Hand>('hand', { deck: plain(deck), seed, down: d, table }))
  }
  const ok = size(deck) >= 40
  useEffect(() => void (ok && !hand && deal(0)), [ok])
  if (!ok) return <p className="empty">Add at least 40 cards to practise hands.</p>
  if (!hand) return <p>Dealing</p>
  const choose = (keep: boolean) => {
    setSaid(keep)
    setScore(([r, n]) => [r + Number(keep === hand.keep), n + 1])
  }
  const seven = 7 - Math.max(0, down - 1)
  return (
    <div className="hands">
      <div className="hand">{hand.hand.map((c, k) => <Picture key={k} i={c} onClick={() => open(c)} />)}{hand.library.slice(0, drawn).map((c, k) => <div className="drawn" key={'d' + k}><Picture i={c} onClick={() => open(c)} /><small>Turn {k + 1}</small></div>)}</div>
      {said === null ? (
        <div className="acts big">
          <button className="main" onClick={() => choose(true)}>Keep{seven < 7 ? ` ${seven}` : ''}</button>
          <button className="main" onClick={() => choose(false)}>Send it back</button>
          <span>{down === 0 ? 'The first new hand is free.' : down === 1 ? 'This was your free new hand. Another costs a card.' : `You would put ${down - 1} on the bottom.`}</span>
        </div>
      ) : (
        <div className="verdict">
          <h2>{hand.keep ? 'Worth keeping' : 'Better sent back'}{said === hand.keep ? '. You agreed' : '. You chose otherwise'}</h2>
          <p>It spends about {hand.value.toFixed(1)} mana by turn 5. Your average hand spends {hand.usual.toFixed(1)}; a new one would give about {hand.next.toFixed(1)}.</p>
          <p>{hand.reasons.join('. ')}.</p>
          <p>These numbers only see mana and cards drawn. A hand with your best plan in it can be worth more.</p>
          <div className="acts">
            <button onClick={() => setDrawn(drawn + 1)}>Draw the next card</button>
            {!said && <button onClick={() => deal(down + 1)}>Next hand, one fewer</button>}
            <button className="main" onClick={() => deal(0)}>New game</button>
          </div>
        </div>
      )}
      <p>{score[1] > 0 && `You and the numbers agree on ${score[0]} of ${score[1]}.`}</p>
      <section>
        <h3>Start from a set-up board</h3>
        <p>{table.length ? <>In play: {table.map((c, k) => <button key={k} className="link" onClick={() => setTable(table.filter((_, j) => j !== k))}><Name i={c} /> (take away) </button>)}</> : 'Put some permanents in play first, then deal.'}</p>
        <button onClick={() => setSetting(!setting)}>{setting ? 'Done' : 'Choose what is in play'}</button>
        {table.length > 0 && <button className="main" onClick={() => deal(0)}>Deal with this board</button>}
        {setting && <div className="stack picker">{[...a.cuts.map(c => c.card), ...a.roles.find(r => r.id === 'land')!.cards].map(c => <Permanent key={c} c={c} on={table.includes(c)} flip={() => setTable(table.includes(c) ? table.filter(x => x !== c) : [...table, c])} />)}</div>}
      </section>
    </div>
  )
}
function Permanent({ c, on, flip }: { c: number; on: boolean; flip: () => void }) {
  const k = useCard(c)
  return !k || /Instant|Sorcery/.test(k.y.split('//')[0]) ? null : <Strip i={c} lit={on} onClick={flip} />
}
