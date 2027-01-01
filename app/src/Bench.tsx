import { useEffect, useRef, useState } from 'react'
import { Lotus, toast } from './pieces'

/** The bots play this deck against the chosen table, several games side by side. */
export type Seated = { name: string; commander: string[]; main: [string, number][]; level?: string }
type Report = {
  done: boolean; end: string; turn: number; cast: Record<string, number>; first_cast: Record<string, number>; drawn: Record<string, number>; damage: Record<string, number>
  stuck_in_hand: string[]; lands: number; lives: number[]; winner: number | null; commander_casts: number; missing: string[]
}
const face = (n: string) => n.split(' // ')[0]
const most = (l: Record<string, number>[]) => Object.entries(l.reduce((t, r) => (Object.entries(r).forEach(([n, v]) => (t[n] = (t[n] ?? 0) + v)), t), {} as Record<string, number>)).sort((x, y) => y[1] - x[1])
const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0)
// Each game needs its own copy of the rules, so phones get one at a time.
const sideBySide = () => (matchMedia('(pointer: coarse)').matches ? 1 : Math.max(1, Math.min(3, Math.floor((navigator.hardwareConcurrency || 2) / 2))))

export function Bench({ seats, ready }: { seats: () => Promise<Seated[]>; ready: boolean }) {
  const [games, setGames] = useState(10)
  const [level, setLevel] = useState(() => (matchMedia('(pointer: coarse)').matches ? 'Easy' : 'Medium worlds=1'))
  const [list, setList] = useState<Report[]>([])
  const [names, setNames] = useState<string[]>([])
  const [now, setNow] = useState<Record<number, Report>>({})
  const [say, setSay] = useState('')
  const [busy, setBusy] = useState(false)
  const workers = useRef<Worker[]>([])
  const stop = () => {
    workers.current.forEach(w => w.terminate())
    workers.current = []
    setBusy(false)
    setNow({})
  }
  useEffect(() => stop, [])
  const play = async () => {
    setList([])
    setSay('Starting the rules engine')
    setBusy(true)
    try {
      const table = await seats()
      setNames(table.map(s => s.name))
      const game = { max_turns: 30 * table.length, seats: table.map(s => ({ commander: s.commander.map(face), main: s.main.flatMap(([n, c]) => Array<string>(c).fill(face(n))), level })) }
      const seed = Math.floor(Math.random() * 1e6)
      const hands = Math.min(sideBySide(), games)
      let open = hands
      for (let h = 0; h < hands; h++) {
        const w = new Worker(new URL('./lab.worker.ts', import.meta.url), { type: 'module' })
        workers.current.push(w)
        w.onerror = () => (stop(), setSay('There was not enough room on this device. It works best on a computer.'))
        w.onmessage = ({ data }) => {
          if (data.failed) (stop(), setSay(navigator.onLine ? `The test stopped: ${data.failed}` : 'The rules engine is not on this device yet. Run this once while online.'))
          else if (data.loading !== undefined) setSay(data.loading || 'The bots are playing')
          else if (data.now) setNow(n => ({ ...n, [h]: data.now }))
          else if (data.out) setList(l => [...l, data.out])
          else if (data.done && --open === 0) (stop(), setSay(''))
        }
        w.postMessage({ base: new URL('./', location.href).href, game, every: hands, from: h, games, seed })
      }
    } catch (e) {
      stop()
      setSay('')
      toast((e as Error).message)
    }
  }
  const over = list.filter(r => r.winner !== null && r.winner !== undefined)
  const wins = over.filter(r => r.winner === 0)
  const fair = names.length ? 100 / names.length : 50
  const share = over.length ? (100 * wins.length) / over.length : 0
  // How far luck alone can move a result of this size.
  const luck = over.length ? Math.round(100 * Math.sqrt((fair / 100) * (1 - fair / 100) / over.length) * 2) : 0
  const damage = most(list.map(r => r.damage))
  const stuck = most(list.map(r => Object.fromEntries(r.stuck_in_hand.map(n => [n, 1]))))
  // The engine counts everybody's turns; people count their own.
  const round = (t: number) => Math.max(1, Math.ceil(t / Math.max(1, names.length)))
  const turns = Object.values(now).map(r => r.turn)
  return (
    <section className="bench">
      <h2>Let the bots test it</h2>
      <p>Computer players take every seat, yours too, and play the whole table out with the full rules. They all play equally well, so the decks make the difference.</p>
      <div className="acts">
        <label>Games <select value={games} disabled={busy} onChange={e => setGames(Number(e.target.value))}>{[5, 10, 20, 50].map(n => <option key={n}>{n}</option>)}</select></label>
        <label>Bots play <select value={level} disabled={busy} onChange={e => setLevel(e.target.value)}><option value="Easy">Relaxed, quick</option><option value="Medium worlds=1">Steady, slower</option></select></label>
        {busy ? <button onClick={stop}>Stop</button> : <button className="main" disabled={!ready} onClick={play}>Run the test</button>}
      </div>
      <p role="status" className="wait">{busy && <Lotus />}<span>{say}{busy && turns.length > 0 && `. ${list.length} of ${games} finished, now on turn ${turns.map(round).join(', ')}`}</span></p>
      {over.length > 0 && (
        <>
          <p className="score"><strong>Won {wins.length} of {over.length}</strong> {over.length >= 10 ? (Math.abs(share - fair) <= luck ? `About what an even table gives (${Math.round(fair)}%).` : share > fair ? `Better than an even table (${Math.round(fair)}%).` : `Below an even table (${Math.round(fair)}%).`) : `An even table gives ${Math.round(fair)}%. Play more games before trusting this.`}</p>
          <ul className="wins">{names.map((n, k) => { const w = over.filter(r => r.winner === k).length; return <li key={k}><span>{n}</span><meter min={0} max={over.length} value={w} aria-label={`${n} won ${w}`} /><span>{w}</span></li> })}</ul>
          <ul>
            {wins.length > 0 && <li>Your wins came on turn {round(mean(wins.map(r => r.turn)))} on average.</li>}
            <li>Your commander was cast {mean(list.map(r => r.commander_casts)).toFixed(1)} times a game.</li>
            {damage.length > 0 && <li>Most damage: {damage.slice(0, 5).map(([n, v]) => `${n} (${v})`).join(', ')}.</li>}
            {stuck.length > 0 && <li>Most often stuck in hand: {stuck.slice(0, 5).map(([n, v]) => `${n} (${v})`).join(', ')}.</li>}
            {list[0].missing.length > 0 && <li>Left out because the engine does not know them: {list[0].missing.join(', ')}.</li>}
          </ul>
          <p><small>The bots make mistakes a person would not, most of all with combos and long plans. Compare two versions of a deck with this rather than reading the number on its own.</small></p>
        </>
      )}
      {list.length > over.length && <p>{list.length - over.length} {list.length - over.length === 1 ? 'game was' : 'games were'} called off without a winner, because nobody could finish or it ran too long.</p>}
    </section>
  )
}
