import { on } from './commands'
import { useEffect, useRef, useState } from 'react'
import { Cards } from './Cards'
import { CardSheet, Combos } from './CardSheet'
import { Carry, Peek, swapper, web } from './drag'
import { card, need, picture, useAsk, useCard } from './engine'
import { Pulse, fly, handAt, sound } from './feel'
import { Hands } from './Hands'
import { PickCard } from './Home'
import { Cuts, Ideas, Swap } from './Ideas'
import { Lab } from './Lab'
import { Menu } from './menu'
import { Numbers } from './Numbers'
import { Palette } from './Palette'
import { Play } from './Play'
import { Name, Sheet, toast } from './pieces'
import { Search } from './Search'
import { Share } from './Share'
import { canRedo, canUndo, change, openDeck, toDecks, plain, redo, refuse, undo, useStore } from './store'
import { program } from './program'
import { About } from './Settings'
import { table } from './theme'
import { Hint, Tour } from './Tour'
import type { Analysis, Combo, Deck } from './types'
import { Web } from './Web'

export type Tab = 'web' | 'cards' | 'ideas' | 'search' | 'cuts' | 'combos' | 'numbers' | 'hands' | 'play' | 'lab' | 'share'
const NAMES: Record<Tab, string> = { web: 'Web', cards: 'Cards', ideas: 'Ideas', search: 'Search', cuts: 'Cuts', combos: 'Combos', numbers: 'Numbers', hands: 'Hands', play: 'Playtest', lab: 'Lab', share: 'Share' }
const SIDE: Tab[] = ['ideas', 'search', 'cuts']
const MAIN: Tab[] = ['web', 'combos', 'numbers', 'hands', 'play', 'lab', 'share']
const BAR: Tab[] = ['web', 'cards', 'ideas', 'search', 'play']
const MORE: [Tab, string][] = [['combos', 'Known combos and their steps'], ['cuts', 'What could go'], ['numbers', 'Curve, lands and odds'], ['hands', 'Practise opening hands'], ['lab', 'Test and hunt combos'], ['share', 'Links, lists and versions']]
const typing = (e: KeyboardEvent) => /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)

function useWide() {
  const q = matchMedia('(min-width: 1000px)')
  const [wide, set] = useState(q.matches)
  useEffect(() => {
    const f = () => set(q.matches)
    q.addEventListener('change', f)
    return () => q.removeEventListener('change', f)
  }, [])
  return wide
}

/** A panel edge you can drag. Double-click puts it back. */
function Edge({ side, width, set }: { side: 'left' | 'right'; width: number; set: (w: number) => void }) {
  const from = useRef<{ x: number; w: number } | null>(null)
  const to = (w: number) => set(Math.max(190, Math.min(innerWidth * 0.42, w)))
  return (
    <div className="edge" role="separator" tabIndex={0} aria-orientation="vertical" aria-label={`Width of the ${side} panel`} aria-valuenow={width}
      onPointerDown={e => ((from.current = { x: e.clientX, w: width }), e.currentTarget.setPointerCapture(e.pointerId))}
      onPointerMove={e => from.current && to(from.current.w + (e.clientX - from.current.x) * (side === 'left' ? 1 : -1))}
      onPointerUp={() => (from.current = null)} onDoubleClick={() => set(side === 'left' ? 280 : 380)}
      onKeyDown={e => (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (e.preventDefault(), e.stopPropagation(), to(width + (e.key === 'ArrowRight' ? 20 : -20) * (side === 'left' ? 1 : -1)))} />
  )
}

export function DeckView({ deck }: { deck: Deck }) {
  const wide = useWide()
  const { guest } = useStore()
  const was = (localStorage.getItem('place:' + deck.id) ?? '').split(',') as Tab[]
  const [main, setMain] = useState<Tab>(NAMES[was[0]] ? was[0] : 'web')
  const [side, setSide] = useState<Tab>(NAMES[was[1]] ? was[1] : 'ideas')
  const [more, setMore] = useState(false)
  const [full, setFull] = useState(false)
  const [away, setAway] = useState(false)
  const [role, setRole] = useState('')
  const [seen, setSeen] = useState<number | null>(null)
  const [lab, setLab] = useState<number[]>([])
  const [boss, setBoss] = useState(false)
  const [settings, setSettings] = useState(false)
  const [finding, setFinding] = useState<{ start: string; mine: boolean } | null>(null)
  const [swapping, setSwapping] = useState<{ card: number; replaces: number } | null>(null)
  const [fresh, setFresh] = useState<Combo | null>(null)
  const [widths, setWidths] = useState<[number, number]>(() => JSON.parse(localStorage.getItem('widths') ?? '[280,380]'))
  const { out: a, error } = useAsk<Analysis>('analyze', { deck: plain(deck), away: away ? 1 : 0, games: 500 })
  const commander = useCard(deck.commanders[0] ?? -1)
  const name = deck.name || commander?.n.split(/,| \/\/ /)[0] || 'New deck'
  const toLab = (cards: number[]) => (setLab(cards), setSeen(null), setMain('lab'))

  useEffect(() => void (document.title = `${name}, Lotusweft`), [name])
  useEffect(() => localStorage.setItem('place:' + deck.id, [main, side].join()), [main, side])
  useEffect(() => localStorage.setItem('widths', JSON.stringify(widths)), [widths])
  swapper.open = (card, replaces) => setSwapping({ card, replaces })
  refuse.current = () => toast('This is somebody else’s deck. Make it yours to change it.', ['Make it mine', () => openDeck({ ...deck })])

  // A card that comes in flies to its stack or its place in the web; one that leaves falls away.
  const last = useRef(deck.cards)
  useEffect(() => {
    const before = new Set(last.current.map(c => c[0]))
    const now = new Set(deck.cards.map(c => c[0]))
    last.current = deck.cards
    const [came, went] = [[...now].filter(c => !before.has(c)), [...before].filter(c => !now.has(c))]
    if (came.length + went.length > 4 || came.length + went.length === 0) return
    const from = handAt()
    void need([...came, ...went]).then(() => {
      for (const c of went) card(c) && fly(picture(card(c)!, 'small'), from, from, true)
      setTimeout(() => {
        for (const c of came) {
          const r = document.querySelector(`[data-strip="${c}"]`)?.getBoundingClientRect() ?? (wide ? undefined : document.querySelector('.bar button:nth-child(2)')?.getBoundingClientRect())
          const spot = web.where?.(c) ?? (r && { x: r.left + Math.min(r.width / 2, 120), y: r.top + r.height / 2 })
          if (spot && card(c)) fly(picture(card(c)!, 'small'), from, spot)
        }
      }, 130)
    })
  }, [deck.cards])

  // A combo that has just become complete lights up the web.
  const known = useRef<{ deck: Set<number>; done: Set<number> } | null>(null)
  useEffect(() => {
    if (!a) return
    const done = a.combos.filter(c => !c.missing.length && !c.needs.length)
    const was = known.current
    known.current = { deck: new Set([...deck.commanders, ...deck.cards.map(c => c[0])]), done: new Set(done.map(c => c.i)) }
    // Only news when a card that was just added completes it, not when the combo list arrives late.
    const news = was ? done.filter(c => !was.done.has(c.i) && [...c.cards, ...c.fills].some(x => !was.deck.has(x))) : []
    if (news.length === 0 || news.length > 12) return
    const c = news[0]
    setFresh(c)
    sound('combo')
    void need(c.cards).then(l => toast(`New combo: ${l.map(x => x.n.split(' // ')[0]).join(' and ')}`, ['Show it', () => setMain('combos')]))
  }, [a])

  // A card that lifts the deck past the bracket somebody aims for is worth saying, with a way back.
  const level = useRef<{ rules: number; cards: number } | null>(null)
  useEffect(() => {
    if (!a) return
    const was = level.current, cards = deck.cards.length
    level.current = { rules: a.bracket.rules, cards }
    if (!guest && was && cards === was.cards + 1 && a.bracket.rules > was.rules && a.bracket.rules > deck.goal) toast(`That makes it bracket ${a.bracket.rules}. You aim for ${deck.goal}`, ['Undo', undo])
  }, [a])

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (typing(e) || document.querySelector('dialog, .menu, .palette')) return
      const ctrl = e.ctrlKey || e.metaKey
      if (ctrl && e.key.toLowerCase() === 'z') e.shiftKey ? redo() : undo()
      else if (ctrl && e.key.toLowerCase() === 'y') redo()
      else if (ctrl && e.key.toLowerCase() === 'k') setFinding({ start: '', mine: false })
      else if (ctrl || e.altKey) return
      else if (e.key === '?') setSettings(true)
      else if (e.key === '/') {
        wide ? setSide('search') : setMain('search')
        setTimeout(() => document.querySelector<HTMLInputElement>('.search input')?.focus(), 50)
      } else if (/^[1-9]$/.test(e.key)) {
        const t = [...MAIN, ...SIDE][Number(e.key) - 1]
        wide && SIDE.includes(t) ? setSide(t) : setMain(t)
      } else if (e.key === 'Escape' && full) setFull(false)
      else if (/^\p{L}$/u.test(e.key)) setFinding({ start: e.key, mine: false })
      else return
      e.preventDefault()
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  }, [wide, full])

  useEffect(() => on('deck', what => {
    if (what === 'find') setFinding({ start: '', mine: false })
    else wide && SIDE.includes(what as Tab) ? setSide(what as Tab) : setMain(what as Tab)
  }), [wide])

  const show = (t: Tab) => {
    if (!a) return <p className="empty">{error ?? 'Reading the deck'}</p>
    const open = setSeen
    switch (t) {
      case 'web': return <Web deck={deck} a={a} away={away} setAway={setAway} open={open} full={full} setFull={setFull} find={() => setFinding({ start: '', mine: true })} fresh={fresh} swap={(card, replaces) => setSwapping({ card, replaces })} />
      case 'cards': return <Cards deck={deck} a={a} open={open} />
      case 'ideas': return <Ideas deck={deck} a={a} open={open} role={role} setRole={setRole} />
      case 'search': return <Search deck={deck} a={a} open={open} />
      case 'cuts': return <Cuts deck={deck} a={a} open={open} />
      case 'combos': return <Combos deck={deck} a={a} open={open} lab={toLab} away={away} setAway={setAway} />
      case 'numbers': return <Numbers deck={deck} a={a} open={open} />
      case 'hands': return <Hands deck={deck} a={a} open={open} />
      case 'play': return <Play deck={deck} a={a} />
      case 'lab': return <Lab deck={deck} a={a} first={lab} open={open} />
      case 'share': return <Share deck={deck} />
    }
  }
  const mainTabs = guest ? MAIN.filter(t => t !== 'lab' && t !== 'play') : MAIN
  const now = wide && !mainTabs.includes(main) ? 'web' : main
  const bare = full && now === 'web'
  const tags: [string, string][] = [...deck.tags.map(t => ['tag:' + t.id, t.name] as [string, string]), ...(a?.roles ?? []).filter(r => r.id !== 'land').map(r => ['role:' + r.id, r.name] as [string, string])]
  return (
    <div className={`deck${wide ? ' wide' : ''}${bare ? ' bare' : ''}`} style={{ ...table(a?.identity ?? 0), '--left': widths[0] + 'px', '--right': widths[1] + 'px' } as React.CSSProperties}>
      {wide && !program && <nav className="site-links" aria-label="Website"><a className="name" href="/" onClick={home}><img src="/mark.svg" alt="" width="36" height="26" />Lotusweft</a><a href="/" onClick={home}>Home</a>{PLACES.map(([to, n]) => <a key={to} href={to}>{n}</a>)}</nav>}
      <header className="top">
        {wide || program ? <button className="plain" onClick={toDecks}>Decks</button> : <Places settings={() => setSettings(true)} />}
        {guest ? <h1 className="title">{name}</h1> : <input className="title" aria-label="Deck name" value={deck.name} placeholder={name} onChange={e => change(() => ({ name: e.target.value }))} />}
        {a && (
          <p className="facts">
            <b className={a.size > 100 ? 'over' : ''}><Pulse v={a.size} />/100</b>{' '}
            <button className={a.bracket.rules > deck.goal ? 'link over' : 'link'} title={`You aim for bracket ${deck.goal}`} onClick={() => setMain('numbers')}>Bracket <Pulse v={a.bracket.rules} /></button>
            {wide && a.size >= 60 && <> <span>score <Pulse v={a.score} good="up" /></span>{a.practice.win_turn && <> <span>wins turn <Pulse v={Math.round(a.practice.win_turn)} good="down" /></span></>}</>}
          </p>
        )}
        {guest ? <button className="main" onClick={() => (openDeck({ ...deck }), toast('It is yours now, saved with your decks'))}>Make it mine</button> : <button className="plain" disabled={!canUndo()} onClick={undo}>Undo</button>}
        {!guest && (wide || canRedo()) && <button className="plain" disabled={!canRedo()} onClick={redo}>Redo</button>}
        {wide && !guest && deck.commanders.length > 0 && <button className="try" title="Play this deck against the computer" onClick={() => setMain('play')}>Playtest</button>}
        {(wide || program) && <button className="plain" onClick={() => setSettings(true)}>Settings</button>}
      </header>
      {guest && <p className="note">This deck opened from a link. Nothing is saved until you make it yours. <button className="link" onClick={() => (localStorage.setItem('place:' + deck.id, 'play,ideas'), setMain('play'), openDeck({ ...deck }), toast('It is yours now, saved with your decks'))}>Play this deck</button></p>}
      {a?.problems.map(p => <Problem key={p.text} text={p.text} cards={p.cards} deck={deck} open={setSeen} />)}
      {deck.commanders.length === 0 && <p className="note">No commander yet, so ideas come from every colour. <button className="link" onClick={() => setBoss(true)}>Pick one</button></p>}
      {!guest && deck.commanders.length > 0 && deck.cards.length === 0 && <p className="note">Next: add cards you like from <button className="link" onClick={() => (wide ? setSide('ideas') : setMain('ideas'))}>Ideas</button>. Nothing goes in until you say so.</p>}
      {wide ? (
        <div className="columns">
          <aside className="left" data-drop="deck" data-tour="cards">{show('cards')}</aside>
          <Edge side="left" width={widths[0]} set={w => setWidths(x => [w, x[1]])} />
          <main>
            <nav className="tabs">{mainTabs.map(t => <button key={t} data-tour={t === 'numbers' ? 'numbers' : t === 'play' ? 'play' : t === 'combos' ? 'more' : undefined} aria-current={now === t ? 'page' : undefined} onClick={() => setMain(t)}>{NAMES[t]}</button>)}</nav>
            <div className={'pane p-' + now}>{show(now)}</div>
          </main>
          {!guest && <><Edge side="right" width={widths[1]} set={w => setWidths(x => [x[0], w])} />
          <aside className="right" data-tour="ideas">
            <nav className="tabs">{SIDE.map(t => <button key={t} aria-current={side === t ? 'page' : undefined} onClick={() => setSide(t)}>{NAMES[t]}</button>)}</nav>
            <div className="pane">{show(side)}</div>
          </aside></>}
        </div>
      ) : (
        <>
          <main className={'pane p-' + main}>{show(main)}</main>
          <nav className="bar">
            {BAR.filter(t => !guest || (t !== 'ideas' && t !== 'search' && t !== 'play')).map(t => <button key={t} data-tour={t === 'web' ? undefined : t} aria-current={main === t ? 'page' : undefined} onClick={() => setMain(t)}>{NAMES[t]}</button>)}
            <button data-tour="more" aria-current={!BAR.includes(main) ? 'page' : undefined} onClick={() => setMore(true)}>{BAR.includes(main) ? 'More' : NAMES[main]}</button>
          </nav>
          {more && <Sheet title="More" close={() => setMore(false)}><div className="ways">{MORE.filter(([t]) => !guest || t === 'numbers' || t === 'combos' || t === 'hands' || t === 'share').map(([t, n]) => <button key={t} onClick={() => (setMain(t), setMore(false))}><strong>{NAMES[t]}</strong><span>{n}</span></button>)}</div></Sheet>}
        </>
      )}
      {!guest && <Tour />}
      {!guest && <Hint id="type" when={wide && deck.cards.length > 2}>Start typing a card’s name anywhere to add it.</Hint>}
      {!guest && <Hint id="over" when={(a?.size ?? 0) > 100}>Over 100 cards. Cuts ranks the weakest, and they glow in the web.</Hint>}
      {!guest && <Hint id="tags" when={!wide && main === 'cards'}>Hold a card, then drag it to another stack.</Hint>}
      <Carry places={tags} />
      <Peek />
      <Menu open={setSeen} lab={toLab} tags={tags} />
      {finding && <Palette deck={deck} a={a} start={finding.start} mine={finding.mine} close={() => setFinding(null)} toWeb={() => setMain('web')} />}
      {swapping && a && <Swap deck={deck} idea={swapping} a={a} close={() => setSwapping(null)} />}
      {seen !== null && <CardSheet i={seen} deck={deck} a={a} open={setSeen} close={() => setSeen(null)} lab={toLab} />}
      {settings && <About close={() => setSettings(false)} />}
      {boss && <Sheet title="Pick a commander" close={() => setBoss(false)} wide><PickCard only="is:commander" hint="Name, colours or what it does" pick={c => (change(d => ({ commanders: [c], cards: d.cards.filter(x => x[0] !== c) })), setBoss(false), toast('Commander set', ['Undo', undo]))} /></Sheet>}
    </div>
  )
}

const PLACES = [['/commanders', 'Commanders'], ['/precons', 'Precons'], ['/themes', 'Themes'], ['/download', 'Download']]
const home = (e: React.MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return
  e.preventDefault()
  openDeck(null)
}
/** The rest of the website, one tap away on a phone. */
function Places({ settings }: { settings: () => void }) {
  const box = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const off = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as globalThis.Node)) box.current?.removeAttribute('open')
    }
    // Coming back with the back button should not find it still open.
    const left = () => box.current?.removeAttribute('open')
    addEventListener('pointerdown', off, true)
    addEventListener('keydown', off)
    addEventListener('pagehide', left)
    return () => (removeEventListener('pointerdown', off, true), removeEventListener('keydown', off), removeEventListener('pagehide', left))
  }, [])
  return (
    <details className="places-menu" ref={box}>
      <summary><img src="/mark.svg" alt="" width="36" height="26" />Menu</summary>
      <nav aria-label="Website"><button onClick={() => openDeck(null)}>Home</button><button onClick={toDecks}>All my decks</button><button onClick={() => (box.current?.removeAttribute('open'), settings())}>Settings</button>{PLACES.map(([to, n]) => <a key={to} href={to}>{n}</a>)}</nav>
    </details>
  )
}

function Problem({ text, cards, deck, open }: { text: string; cards: number[]; deck: Deck; open: (i: number) => void }) {
  const [hide, setHide] = useState(false)
  useEffect(() => setHide(false), [deck.id, cards.length])
  if (hide) return null
  return (
    <p className="note warn">
      {text}: {cards.slice(0, 6).map((c, k) => <span key={c}>{k > 0 && ', '}<button className="link" onClick={() => open(c)}><Name i={c} /></button></span>)}{cards.length > 6 && ` and ${cards.length - 6} more`}{' '}
      {/^(Banned|Outside|More)/.test(text) && <button className="link" onClick={() => (change(d => ({ cards: text.startsWith('More') ? d.cards.map(x => (cards.includes(x[0]) ? [x[0], 1] : x) as [number, number]) : d.cards.filter(x => !cards.includes(x[0])) })), toast('Fixed', ['Undo', undo]))}>{text.startsWith('More') ? 'Keep one of each' : 'Take them out'}</button>}{' '}
      <button className="link" onClick={() => setHide(true)}>Hide</button>
    </p>
  )
}
