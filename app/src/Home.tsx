import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ask, useAsk, useStatus } from './engine'
import { QUESTIONS, START, type Answer } from './interview'
import { Lotus, Name, Picture, Sheet, toast } from './pieces'
import { AccountButton } from './Account'
import { on, run } from './commands'
import { calm } from './feel'
import { program } from './program'
import income from '../../pages/income.json'
import { blank, fromLink, openDeck, removeDeck, size, useStore } from './store'
import { COLORS, mask, table } from './theme'
import { useCard } from './engine'
import type { Deck, Found } from './types'
import { About } from './Settings'

type Start = 'commander' | 'theme' | 'card' | 'interview' | 'paste' | 'precon'
const WAYS: [Start, string, string][] = [
  ['commander', 'A commander', 'You know who leads'],
  ['theme', 'A theme', 'Tokens, graveyards, squirrels'],
  ['card', 'One card you love', 'Build a deck around it'],
  ['interview', 'No idea yet', 'A few quick questions'],
  ['paste', 'A list', 'Paste it from anywhere'],
  ['precon', 'A precon', 'Start from a box'],
]

// Little atomic-age signs, one per way in.
const SIGNS: Record<string, ReactNode> = {
  commander: <><circle cx="32" cy="32" r="11" className="a" /><ellipse cx="32" cy="32" rx="28" ry="9" transform="rotate(-28 32 32)" /><circle cx="56" cy="17" r="4" className="b" /></>,
  theme: <><ellipse cx="32" cy="32" rx="27" ry="10" /><ellipse cx="32" cy="32" rx="27" ry="10" transform="rotate(60 32 32)" /><ellipse cx="32" cy="32" rx="27" ry="10" transform="rotate(120 32 32)" /><circle cx="32" cy="32" r="6" className="a" /></>,
  card: <><rect x="17" y="10" width="28" height="42" rx="5" transform="rotate(-9 31 31)" className="b" /><path d="M46 4q1 12 13 13-12 1-13 13-1-12-13-13 12-1 13-13Z" className="a" /></>,
  interview: <><path d="M14 46C6 20 36 2 52 16 40 16 30 24 30 40c0 10-12 14-16 6Z" className="a" /><circle cx="46" cy="46" r="6" className="b" /></>,
  paste: <><path d="M8 16h34M8 30h46M8 44h26" /><circle cx="52" cy="16" r="5" className="a" /><circle cx="44" cy="44" r="5" className="b" /></>,
  precon: <><path d="M32 4c12 10 14 26 10 40H22C18 30 20 14 32 4Z" className="b" /><circle cx="32" cy="24" r="6" className="a" /><path d="M21 34 10 50l12-4M43 34l11 16-12-4M32 48v12" /></>,
}

export function newDeck(part: Partial<Deck>) {
  const d = { ...blank(), ...part }
  openDeck(d)
}

export function Home() {
  const { decks } = useStore()
  const [start, setStart] = useState<Start | null>(null)
  const [about, setAbout] = useState(false)
  // The program's menus reach these sheets too.
  useEffect(() => on('home', what => (what === 'settings' ? setAbout(true) : setStart(what as Start))), [])
  const sheets = <>{start && <Starter kind={start} close={() => setStart(null)} />}{about && <About close={() => setAbout(false)} />}</>
  if (program)
    return (
      <main className="home library" style={table(0)}>
        <nav aria-label="Start">
          <h2>New deck from</h2>
          {WAYS.map(([id, name, note]) => <button key={id} title={note} onClick={() => setStart(id)}>{name}</button>)}
          <h2>Files</h2>
          <button onClick={() => run('open')}>Open a deck file</button>
          <AccountButton />
          <button onClick={() => setAbout(true)}>Settings</button>
        </nav>
        <div>
          <section>
            <h2>Your decks</h2>
            {decks.length ? <div className="decks">{decks.map(d => <DeckTile key={d.id} d={d} />)}</div> : <p>No decks yet. Pick a way to start on the left, or drop a deck file anywhere in this window.</p>}
          </section>
          <section><h2>Somebody new to lead</h2><p>Commanders few people build around. Different ones every day.</p><Strangers /></section>
        </div>
        {sheets}
      </main>
    )
  return (
    <main className="home" id="start">
      <Corner><AccountButton /><button className="plain" onClick={() => setAbout(true)}>Settings</button></Corner>
      <section>
        <h2>Start a deck from</h2>
        <div className="ways">
          {WAYS.map(([id, name, note]) => (
            <button key={id} onClick={() => setStart(id)}><svg viewBox="0 0 64 64" aria-hidden="true">{SIGNS[id]}</svg><strong>{name}</strong><span>{note}</span></button>
          ))}
        </div>
      </section>
      {decks.length > 0 && (
        <section id="decks">
          <h2>Your decks</h2>
          <div className="decks">{decks.map(d => <DeckTile key={d.id} d={d} />)}</div>
        </section>
      )}
      <section>
        <h2>Somebody new to lead</h2>
        <p>Commanders few people build around. Different ones every day.</p>
        <Strangers />
      </section>
      {income.tip && <p><a href={income.tip} target="_blank" rel="noopener">Chip in</a> if you would like to keep it going.</p>}
      {sheets}
    </main>
  )
}

/** The website's own header has a place for these buttons. */
function Corner({ children }: { children: ReactNode }) {
  const at = document.getElementById('corner')
  return at && createPortal(children, at)
}

function Strangers() {
  const { out } = useAsk<Found>('search', { text: 'is:commander', sort: 'gems', take: 400 })
  const day = Math.floor(Date.now() / 864e5)
  const list = out?.cards.map((c, k) => [c, ((k + 1) * 7919 * (day + 13)) % 10007]).sort((a, b) => a[1] - b[1]).slice(0, 12) ?? []
  return <div className="strangers">{list.map(([c]) => <Picture key={c} i={c} onClick={() => newDeck({ commanders: [c] })} />)}</div>
}

function DeckTile({ d }: { d: Deck }) {
  const boss = d.commanders[0] ?? d.cards[0]?.[0]
  const c = useCard(boss ?? -1)
  return (
    <div className="deck-tile" style={table(mask(c?.c ?? ''))}>
      {boss !== undefined ? <Picture i={boss} onClick={() => openDeck(d)} /> : <button className="card" onClick={() => openDeck(d)}><span className="words">Empty deck</span></button>}
      <button className="link" onClick={() => openDeck(d)}>{d.name || (boss !== undefined ? <Name i={boss} /> : 'New deck')}</button>
      <small>{size(d)} cards</small>
      <button className="plain" onClick={() => openDeck({ ...d, id: blank().id, name: `${d.name || c?.n.split(/,| \/\/ /)[0] || 'Deck'} copy`, changed: Date.now() })}>Copy</button>
      <button className="plain" onClick={async () => { const back = await removeDeck(d); toast('Deck deleted', ['Undo', back]) }}>Delete</button>
    </div>
  )
}

function Starter({ kind, close }: { kind: Start; close: () => void }) {
  const title = { commander: 'Pick a commander', theme: 'Pick a theme', card: 'Which card do you love?', interview: 'Finding your deck', paste: 'Paste a deck list', precon: 'Pick a precon' }[kind]
  return (
    <Sheet title={title} close={close} wide>
      {kind === 'commander' && <PickCard only="is:commander" pick={c => newDeck({ commanders: [c] })} hint="Name, colours or what it does" />}
      {kind === 'card' && <Pet />}
      {kind === 'theme' && <Theme />}
      {kind === 'interview' && <Interview />}
      {kind === 'paste' && <Paste />}
      {kind === 'precon' && <Precons />}
    </Sheet>
  )
}

/** On a touch screen a tap first shows the card big enough to read, with a button to take it. */
function useLook(pick: (c: number) => void, take: string): [(c: number) => void, ReactNode] {
  const [at, setAt] = useState<number | null>(null)
  const touch = matchMedia('(pointer: coarse)').matches
  return [touch ? setAt : pick, at !== null && <Sheet title="A closer look" close={() => setAt(null)}><div className="look"><button className="main" onClick={() => pick(at)}>{take}</button><Picture i={at} big /></div></Sheet>]
}

export function PickCard({ only, pick, hint, within, take = 'Lead with this card' }: { take?: string; only?: string; pick: (c: number) => void; hint: string; within?: number }) {
  const [text, setText] = useState('')
  const { out } = useAsk<Found>('search', { text: `${text} ${only ?? ''}`.trim(), within, sort: text ? 'best' : 'staples', take: 48 })
  const [tap, look] = useLook(pick, take)
  return (
    <>
      {look}
      <input type="search" autoFocus placeholder={hint} aria-label={hint} value={text} onChange={e => setText(e.target.value)} />
      {out && out.cards.length === 0 && <p className="empty">Nothing found. Try fewer words.</p>}
      <div className="grid">{out?.cards.map(c => <Picture key={c} i={c} onClick={() => tap(c)} />)}</div>
    </>
  )
}

/** Commanders with the reason each one fits. */
export function Bosses({ wish, extra }: { wish: object; extra?: Partial<Deck> }) {
  const { out } = useAsk<[number, number, string[]][]>('commanders', { take: 30, ...wish })
  const [tap, look] = useLook(c => newDeck({ commanders: [c], ...extra }), 'Lead with this card')
  if (out && out.length === 0) return <p className="empty">No commander fits all of that. Take something away.</p>
  return (
    <div className="bosses">
      {look}
      {out?.map(([c, , why]) => (
        <div key={c}>
          <Picture i={c} onClick={() => tap(c)} />
          <p>{[...new Set(why)].slice(0, 3).join('. ')}</p>
        </div>
      ))}
    </div>
  )
}

function Pet() {
  const [card, setCard] = useState<number | null>(null)
  if (card === null) return <PickCard pick={setCard} take="Build around this card" hint="Card name, or what it does" />
  return (
    <>
      <p>Commanders that want <b><Name i={card} /></b>. <button className="link" onClick={() => setCard(null)}>Pick another card</button></p>
      <Bosses wish={{ card }} extra={{ cards: [[card, 1]], liked: [card] }} />
      <p><button onClick={() => newDeck({ cards: [[card, 1]], liked: [card] })}>Start without a commander</button></p>
    </>
  )
}

export type Engines = { engines: [string, string, string, string][]; kinds: string[]; roles: [string, string][] }

function Theme() {
  const { out } = useAsk<Engines>('engines', null)
  const [plan, setPlan] = useState<Record<string, number>>({})
  const [colors, setColors] = useState<number | null>(null)
  const [kind, setKind] = useState('')
  const flip = (k: string) => setPlan(p => (p[k] ? Object.fromEntries(Object.entries(p).filter(x => x[0] !== k)) : { ...p, [k]: 1 }))
  const found = useRef<HTMLHeadingElement>(null), some = Object.keys(plan).length > 0
  // The commanders start below all those themes, so the first choice brings them into view.
  useEffect(() => void (some && found.current?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' })), [some])
  const kinds = out?.kinds.filter(k => !plan[k] && kind && k.toLowerCase().startsWith(kind.trim().toLowerCase())).slice(0, 8) ?? []
  return (
    <>
      <div className="chips">
        {Object.keys(plan).filter(k => out?.kinds.includes(k)).map(k => <button key={k} aria-pressed="true" onClick={() => flip(k)}>{k}</button>)}
        {out?.engines.map(([id, name]) => <button key={id} aria-pressed={!!plan[id]} onClick={() => flip(id)}>{name}</button>)}
      </div>
      <input type="search" placeholder="Creature type, such as squirrel" aria-label="Creature type" value={kind} onChange={e => setKind(e.target.value)} />
      {kinds.length > 0 && <div className="chips">{kinds.map(k => <button key={k} onClick={() => (flip(k), setKind(''))}>{k}</button>)}</div>}
      <Colors value={colors} set={setColors} />
      {some && <div className="found"><h3 ref={found}>Commanders for {Object.keys(plan).map(k => out?.engines.find(e => e[0] === k)?.[1] ?? k).join(' and ').toLowerCase()}</h3>
      <Bosses wish={{ plan, colors }} extra={{ plan: {} }} /></div>}
    </>
  )
}

export function Colors({ value, set }: { value: number | null; set: (v: number | null) => void }) {
  return (
    <div className="chips" role="group" aria-label="Colours">
      <button aria-pressed={value === null} onClick={() => set(null)}>Any colours</button>
      {COLORS.map((c, i) => <button key={c} aria-pressed={value !== null && !!((value >> i) & 1)} onClick={() => set((value ?? 0) ^ (1 << i) || null)}>{c}</button>)}
    </div>
  )
}

function Interview() {
  const [said, setSaid] = useState<{ at: string; a: Answer }[]>([])
  const last = said.at(-1)
  const at = last ? last.a.next : START
  const back = said.length > 0 && <button className="plain" onClick={() => setSaid(said.slice(0, -1))}>Back</button>
  if (at) {
    const q = QUESTIONS[at]
    return (
      <div className="interview">
        <h3>{q.ask}</h3>
        {q.answers.map(a => <button key={a.say} onClick={() => setSaid([...said, { at, a }])}>{a.say}</button>)}
        {back}
      </div>
    )
  }
  const plan: Record<string, number> = {}
  for (const { a } of said) for (const [k, v] of Object.entries(a.plan ?? {})) plan[k] = Math.max(plan[k] ?? 0, v)
  const colors = said.find(s => s.a.colors)?.a.colors
  return <><p>{said.map(s => s.a.say).join('. ')}. {back}</p><Wanted plan={plan} has={colors ?? 0} gems={said.some(s => s.a.gems)} /></>
}

/** The interview asks for one colour the deck must have, not for the exact colours. */
function Wanted({ plan, has, gems }: { plan: Record<string, number>; has: number; gems: boolean }) {
  const { out } = useAsk<[number, number, string[]][]>('commanders', { plan, gems, take: 400 })
  const list = out?.slice(0, 400) ?? []
  return (
    <div className="bosses">
      {list.map(([c, , why]) => <Maybe key={c} c={c} has={has} why={why} />)}
    </div>
  )
}
function Maybe({ c, has, why }: { c: number; has: number; why: string[] }) {
  const card = useCard(c)
  if (!card || (mask(card.c) & has) !== has) return null
  return <div><Picture i={c} onClick={() => newDeck({ commanders: [c] })} /><p>{[...new Set(why)].slice(0, 3).join('. ')}</p></div>
}

export type Import = { commanders: number[]; cards: [number, number][]; maybe: [number, number][]; problems: { line: string; count: number; guesses: number[] }[] }

function Paste() {
  const [text, setText] = useState('')
  const [got, setGot] = useState<Import | null>(null)
  const [fixed, setFixed] = useState<Record<number, number | null>>({})
  const read = async () => {
    const r = await ask<Import>('import', text)
    setFixed({})
    setGot(r)
    if (r.problems.length === 0 && r.cards.length + r.commanders.length > 0) done(r, {})
  }
  const done = (r: Import, fix: Record<number, number | null>) => {
    const cards = [...r.cards]
    r.problems.forEach((p, k) => {
      const c = fix[k]
      if (c != null && !cards.some(x => x[0] === c)) cards.push([c, p.count])
    })
    newDeck({ commanders: r.commanders, cards, maybe: r.maybe.map(m => m[0]) })
    toast(`Loaded ${cards.reduce((n, c) => n + c[1], 0) + r.commanders.length} cards${r.maybe.length ? `, and ${r.maybe.length} set aside as maybes` : ''}`)
  }
  if (got && (got.problems.length > 0 || got.cards.length + got.commanders.length === 0)) {
    if (got.cards.length + got.commanders.length + got.problems.length === 0) return <p className="empty">There are no cards in that text. <button className="link" onClick={() => setGot(null)}>Try again</button></p>
    return (
      <>
        <p>{got.cards.reduce((n, c) => n + c[1], 0) + got.commanders.length} cards read. These lines need a look:</p>
        {got.problems.map((p, k) => (
          <div className="problem" key={k}>
            <code>{p.line}</code>
            <div className="chips">
              {p.guesses.slice(0, 4).map(g => <button key={g} aria-pressed={fixed[k] === g} onClick={() => setFixed({ ...fixed, [k]: g })}><Name i={g} /></button>)}
              <button aria-pressed={fixed[k] === null} onClick={() => setFixed({ ...fixed, [k]: null })}>Leave it out</button>
            </div>
          </div>
        ))}
        <button className="main" onClick={() => done(got, fixed)}>Load the deck</button>
      </>
    )
  }
  return (
    <>
      <p>Works with a Lotusweft link, and with text from Moxfield, Archidekt, ManaBox, MTGO, Arena or a plain list.</p>
      <textarea rows={12} autoFocus value={text} onChange={e => setText(e.target.value)} placeholder={'Commander\n1 Meren of Clan Nel Toth\n\nDeck\n1 Sol Ring\n1 Viscera Seer'} aria-label="Deck list" />
      <label className="file">Or open a file <input type="file" accept=".txt,.csv,.dec,.dek" onChange={async e => setText((await e.target.files?.[0]?.text()) ?? '')} /></label>
      <button className="main" disabled={!text.trim()} onClick={() => (text.includes('#d=') ? fromLink(text).then(d => d && openDeck(d), () => toast('That link is damaged, so the deck could not be read')) : read())}>Read the list</button>
    </>
  )
}

type Precon = { n: string; s: string; e: string; b: number[]; c: [number, number][] }
function Precons() {
  const { out, error } = useAsk<Precon[]>('precons', null)
  const [text, setText] = useState('')
  const list = (out ?? []).filter(p => (p.n + ' ' + p.e).toLowerCase().includes(text.toLowerCase())).sort((a, b) => (b.e > a.e ? 1 : -1))
  if (error) return <p className="empty">The precon list is not on this device yet. Open this once while online.</p>
  return (
    <>
      <input type="search" placeholder="Precon name or year" aria-label="Precon name or year" value={text} onChange={e => setText(e.target.value)} />
      <div className="bosses">
        {list.slice(0, 60).map(p => (
          <div key={p.n + p.s}>
            <Picture i={p.b[0]} onClick={() => newDeck({ name: p.n, commanders: p.b, cards: p.c.filter(c => !p.b.includes(c[0])) })} />
            <p><strong>{p.n}</strong> {p.e.slice(0, 4)}</p>
          </div>
        ))}
      </div>
    </>
  )
}

export function Loading() {
  const s = useStatus()
  return (
    <main className="loading">
      <Lotus share={s.failed ? 0 : s.loading} />
      {s.failed ? (
        <><h2>The cards did not load</h2><p>{s.failed}</p><button onClick={() => location.reload()}>Try again</button></>
      ) : (
        <><h2>{s.loading < 0.99 ? (program ? 'Opening your cards' : 'Fetching every Commander card') : 'Reading the cards'}</h2><progress max={1} value={s.loading} aria-label="Loading cards" />{!program && <small>About 12 MB the first time. After that it works without internet.</small>}</>
      )}
    </main>
  )
}
