import { useEffect, useMemo, useRef, useState } from 'react'
import { ask, card, need, useAsk } from './engine'
import { carrying, grab } from './drag'
import { buzz, calm, sound } from './feel'
import { Name, Picture, Sheet, WhyLine, toast } from './pieces'
import { add, change, cut, maybe, pass, plain, setting, swap, undo, useStore } from './store'
import type { Analysis, Deck, Idea } from './types'

const SORTS = [['gems', 'Hidden gems'], ['all', 'Best fit'], ['staples', 'Staples']]

/** An endless feed: swipe right to add, left to pass, up for maybe. */
export function Ideas({ deck, a, open, role, setRole }: { deck: Deck; a: Analysis; open: (i: number) => void; role: string; setRole: (r: string) => void }) {
  const [sort, setSort] = useState('gems')
  const [feed, setFeed] = useState<Idea[]>([])
  const [busy, setBusy] = useState(false)
  const [swapping, setSwapping] = useState<Idea | null>(null)
  const turn = useRef(0)
  const [kind, value] = role.split(':')
  const want = { deck: plain(deck), sort, role: kind === 'role' ? value : null, engine: kind === 'plan' ? value : null, max_bracket: deck.goal, take: 14 }

  const more = async (fresh: boolean) => {
    const mine = ++turn.current
    setBusy(true)
    const shown = fresh ? [] : feed.filter(f => !deck.cards.some(c => c[0] === f.card) && !deck.passed.includes(f.card))
    const list = await ask<Idea[]>('ideas', { ...want, take: shown.length + 14 })
    if (mine !== turn.current) return
    const known = new Set(shown.map(s => s.card))
    setFeed([...shown, ...list.filter(i => !known.has(i.card))])
    setBusy(false)
  }
  useEffect(() => void more(true), [sort, role, deck.goal, deck.id, deck.commanders.join()])
  const left = feed.filter(f => !deck.cards.some(c => c[0] === f.card) && !deck.passed.includes(f.card) && !deck.maybe.includes(f.card) && !deck.commanders.includes(f.card))
  useEffect(() => {
    if (left.length < 5 && !busy && feed.length > 0) void more(false)
  }, [left.length])

  const habit = useHabit(deck)
  const { ideas } = useStore()
  // Arrows work on the first idea: right adds, left passes, up is maybe.
  const first = useRef<(w: 'add' | 'pass' | 'maybe') => void>(() => {})
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const way = ({ ArrowRight: 'add', ArrowLeft: 'pass', ArrowUp: 'maybe' } as const)[e.key as 'ArrowUp']
      if (!way || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT|CANVAS/.test((e.target as HTMLElement).tagName) || document.querySelector('dialog, .menu')) return
      e.preventDefault()
      first.current(way)
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  }, [])
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const o = new IntersectionObserver(e => e[0].isIntersecting && !busy && left.length > 4 && more(false), { rootMargin: '400px' })
    if (end.current) o.observe(end.current)
    return () => o.disconnect()
  })
  return (
    <div className={'ideas ' + ideas}>
      <div className="chips controls">
        {SORTS.map(([id, name]) => <button key={id} aria-pressed={sort === id} onClick={() => setSort(id)}>{name}</button>)}
        <select value={role} onChange={e => setRole(e.target.value)} aria-label="Only ideas for">
          <option value="">For anything</option>
          <optgroup label="Jobs">{a.roles.map(r => <option key={r.id} value={'role:' + r.id}>{r.name} ({Math.max(r.have, r.cards.length)}{r.target > 0 && ` of ${r.target}`})</option>)}</optgroup>
          <optgroup label="Your plan">{a.plan.slice(0, 12).map(p => <option key={p.key} value={'plan:' + p.key}>{p.name}</option>)}</optgroup>
        </select>
        <button onClick={() => setting('ideas', ideas === 'big' ? 'compact' : 'big')}>{ideas === 'big' ? 'Compact' : 'Big'}</button>
      </div>
      {habit && (
        <div className="asks">
          <p>You keep passing {habit.say}. Leave them out from now on?</p>
          <button onClick={() => change(d => ({ never: [...d.never, habit.filter] }))}>Leave them out</button>
          <button className="plain" onClick={() => change(d => ({ never: [...d.never, `-(${habit.filter}) ${habit.filter}`] }))}>No, keep showing them</button>
        </div>
      )}
      {left.map((i, k) => <One key={i.card} i={i} first={k === 0 ? first : undefined} compact={ideas === 'compact'} open={open} full={a.size >= 100} swapWith={() => setSwapping(i)} />)}
      {!busy && left.length === 0 && <p className="empty">No more ideas here. Try another list or another job.</p>}
      <div ref={end} />
      {swapping && <Swap deck={deck} idea={swapping} a={a} close={() => setSwapping(null)} />}
    </div>
  )
}

/** Something most of the last passes share, if it is not already a rule. */
function useHabit(deck: Deck) {
  const last = deck.passed.slice(-6)
  const [cards, setCards] = useState(0)
  useEffect(() => void need(last).then(() => setCards(n => n + 1)), [last.join()])
  return useMemo(() => {
    if (last.length < 5) return null
    const list = last.map(i => card(i)).filter(c => !!c)
    const tests: [string, string, (c: (typeof list)[0]) => boolean][] = [
      ['Auras', 't:aura', c => c.y.includes('Aura')],
      ['Equipment', 't:equipment', c => c.y.includes('Equipment')],
      ['planeswalkers', 't:planeswalker', c => c.y.includes('Planeswalker')],
      ['instants and sorceries', '(t:instant or t:sorcery)', c => /Instant|Sorcery/.test(c.y)],
      ['enchantments', 't:enchantment', c => c.y.includes('Enchantment')],
      ['artifacts', 't:artifact', c => c.y.includes('Artifact')],
      ['cards that cost six or more', 'mv>=6', c => c.v >= 6],
      ['cards that find other cards', 'otag:tutor', c => c.roles.includes('tutor')],
      ['counterspells', 'otag:counterspell', c => c.roles.includes('counter')],
      ['board wipes', 'otag:sweeper', c => c.roles.includes('wipe')],
    ]
    const t = tests.find(([, filter, f]) => list.filter(f).length >= 5 && !deck.never.some(n => n.includes(filter)))
    return t ? { say: t[0], filter: t[1] } : null
  }, [cards, deck.never])
}

/** Something you can push to a side. Fingers only; a mouse drags the card itself. */
function useSwipe(ways: { left?: string; right?: string; up?: string }, act: (way: string) => void) {
  const box = useRef<HTMLElement>(null)
  const from = useRef<{ x: number; y: number; id: number; way: '' | 'x' | 'y' } | null>(null)
  const shift = (x: number, y: number) => {
    const el = box.current
    if (!el) return
    el.style.transition = x || y ? 'none' : ''
    el.style.transform = x || y ? `translate(${x}px, ${y}px) rotate(${x / 40}deg)` : ''
    const way = (x > 80 ? ways.right : x < -80 ? ways.left : y < -60 ? ways.up : '') ?? ''
    if (way && el.dataset.way !== way) buzz()
    el.dataset.way = way
  }
  return {
    ref: box,
    onPointerDown: (e: React.PointerEvent) => void (e.pointerType !== 'mouse' && (from.current = { x: e.clientX, y: e.clientY, id: e.pointerId, way: '' })),
    onPointerMove: (e: React.PointerEvent) => {
      const f = from.current
      if (!f || f.id !== e.pointerId || carrying()) return
      const [x, y] = [e.clientX - f.x, e.clientY - f.y]
      if (!f.way && Math.hypot(x, y) > 12) {
        f.way = Math.abs(x) > Math.abs(y) ? 'x' : 'y'
        if (f.way === 'x') e.currentTarget.setPointerCapture(e.pointerId)
      }
      if (f.way === 'x') shift(x, Math.min(0, y))
    },
    onPointerUp: () => {
      const way = box.current?.dataset.way
      from.current = null
      if (!way || !box.current) return shift(0, 0)
      const el = box.current
      if (calm()) return act(way)
      el.animate([{}, { transform: way === ways.up ? 'translateY(-130%)' : `translateX(${way === ways.right ? 120 : -120}%) rotate(${way === ways.right ? 8 : -8}deg)`, opacity: 0 }], { duration: 170, easing: 'ease-in' }).onfinish = () => (act(way), shift(0, 0))
    },
    onPointerCancel: () => ((from.current = null), shift(0, 0)),
  }
}

function One({ i, open, full, swapWith, compact, first }: { i: Idea; open: (c: number) => void; full: boolean; swapWith: () => void; compact: boolean; first?: React.RefObject<(w: 'add' | 'pass' | 'maybe') => void> }) {
  const name = () => card(i.card)?.n.split(' // ')[0] ?? 'Card'
  const act = (what: string) => {
    ;({ add, pass, maybe })[what as 'add'](i.card)
    sound(what === 'pass' ? 'cut' : 'add')
    toast({ add: `${name()} is in`, pass: `${name()} passed`, maybe: `${name()} is a maybe` }[what]!, ['Undo', undo])
  }
  if (first) first.current = act
  const swipe = useSwipe({ right: 'add', left: 'pass', up: 'maybe' }, act)
  return (
    <article className="idea" data-first={first ? '' : undefined} {...swipe}>
      <div {...grab({ card: i.card })}><Picture i={i.card} big={!compact} onClick={() => open(i.card)} /></div>
      <div>
        <h3><Name i={i.card} /></h3>
        {i.why.slice(0, compact ? 1 : 3).map((w, k) => <WhyLine key={k} w={w} open={open} />)}
        {!compact && <p className="rare">{i.rarity}{i.sort === 'staple' ? '. A staple' : ''}</p>}
        {!compact && full && i.replaces !== null && <p className="why">Could replace <button className="link" onClick={swapWith}><Name i={i.replaces} /></button></p>}
      </div>
      <div className="acts">
        <button className="main" onClick={() => act('add')}>Add</button>
        <button onClick={() => act('maybe')}>Maybe</button>
        <button onClick={() => act('pass')}>Pass</button>
        {full && i.replaces !== null && <button onClick={swapWith}>{compact ? 'Swap' : 'Try the swap'}</button>}
      </div>
    </article>
  )
}

function CutRow({ c, open, go, keep }: { c: Analysis['cuts'][0]; open: (i: number) => void; go: () => void; keep: () => void }) {
  return (
    <article className="idea" {...useSwipe({ left: 'pass', right: 'add' }, w => (w === 'pass' ? go() : keep()))}>
      <div {...grab({ card: c.card })}><Picture i={c.card} onClick={() => open(c.card)} /></div>
      <div>
        <h3><Name i={c.card} /></h3>
        {c.reasons.map((w, k) => <WhyLine key={k} w={w} open={open} />)}
        <div className="acts"><button onClick={go}>Cut</button><button onClick={keep}>Keep</button></div>
      </div>
    </article>
  )
}

/** Before and after, measured the same way, before anything changes. */
export function Swap({ deck, idea, a, close }: { deck: Deck; idea: { card: number; replaces: number | null }; a: Analysis; close: () => void }) {
  const [out, setOut] = useState(idea.replaces!)
  const after = { ...deck, cards: [...deck.cards.filter(c => c[0] !== out), [idea.card, 1]] as [number, number][] }
  const { out: b } = useAsk<Analysis>('analyze', { deck: plain(after), games: 1200 })
  const { out: now } = useAsk<Analysis>('analyze', { deck: plain(deck), games: 1200 })
  const links = (x: Analysis, c: number) => new Set(x.links.filter(l => l.kind !== 'clash' && (l.a === c || l.b === c)).map(l => (l.a === c ? l.b : l.a))).size
  const turns = (x: Analysis) => (x.practice.win_turn ? 'turn ' + x.practice.win_turn.toFixed(0) : 'after turn 15')
  const row = (name: string, f: (x: Analysis) => string | number) => now && b && <tr><th scope="row">{name}</th><td>{f(now)}</td><td>{f(b)}</td></tr>
  return (
    <Sheet title="Try the swap" close={close}>
      <div className="pair">
        <div><p>Out</p><Picture i={out} /></div>
        <div><p>In</p><Picture i={idea.card} /></div>
      </div>
      <table>
        <thead><tr><th /><th>Before</th><th>After</th></tr></thead>
        <tbody>
          {row('Score against your plan', x => x.score)}
          {now && b && <tr><th scope="row">Cards it works with</th><td>{links(now, out)}</td><td>{links(b, idea.card)}</td></tr>}
          {row('Complete combos', x => x.combos.filter(c => !c.missing.length && !c.needs.length).length)}
          {row('Alone at the table, wins by', turns)}
          {row('Average cost', x => x.mana.average.toFixed(2))}
          {row('Bracket by the rules', x => x.bracket.rules)}
        </tbody>
      </table>
      <p>Or take out: <select value={out} onChange={e => setOut(Number(e.target.value))}>{a.cuts.slice(0, 30).map(c => <option key={c.card} value={c.card}>{card(c.card)?.n ?? c.card}</option>)}</select></p>
      <button className="main" onClick={() => (swap(out, idea.card), toast('Swapped', ['Undo', undo]), close())}>Make the swap</button>
    </Sheet>
  )
}

/** Ranked weakest first, or two at a time. */
export function Cuts({ deck, a, open }: { deck: Deck; a: Analysis; open: (i: number) => void }) {
  const over = a.size - 100
  const [duel, setDuel] = useState(false)
  const [safe, setSafe] = useState<number[]>([])
  const pair = a.cuts.map(c => c.card).filter(c => !safe.includes(c)).slice(0, 2)
  const heavy = a.roles.filter(r => r.id !== 'land' && r.target > 0 && r.have > r.target + 2)
  const go = (c: number) => (cut(c), sound('cut'), toast(`${card(c)?.n} is out`, ['Undo', undo]))
  return (
    <div className="cuts">
      <p>{over > 0 ? <strong>{over} {over === 1 ? 'card' : 'cards'} too many.</strong> : over < 0 ? `Room for ${-over} more.` : 'Exactly 100 cards.'} {heavy.length > 0 && <>Crowded jobs: {heavy.map(r => `${r.name.toLowerCase()} (${r.have}, about ${r.target} is usual)`).join(', ')}.</>}</p>
      <div className="chips controls"><button aria-pressed={!duel} onClick={() => setDuel(false)}>Ranked</button><button aria-pressed={duel} onClick={() => setDuel(true)}>Head to head</button></div>
      {duel ? (
        pair.length === 2 ? (
          <>
            <p>Which one stays?</p>
            <div className="pair">
              {pair.map((c, k) => (
                <div key={c}>
                  <Picture i={c} onClick={() => (setSafe([...safe, c]), go(pair[1 - k]))} />
                  {a.cuts.find(x => x.card === c)?.reasons.map((w, j) => <WhyLine key={j} w={w} />)}
                </div>
              ))}
            </div>
            <button className="plain" onClick={() => setSafe([...safe, ...pair])}>Both stay</button>
          </>
        ) : <p className="empty">You have kept everything else. <button className="link" onClick={() => setSafe([])}>Start over</button></p>
      ) : (
        a.cuts.filter(c => !safe.includes(c.card)).slice(0, 40).map(c => <CutRow key={c.card} c={c} open={open} go={() => go(c.card)} keep={() => setSafe([...safe, c.card])} />)
      )}
      {safe.length > 0 && <p>{safe.length} kept out of this list. <button className="link" onClick={() => setSafe([])}>Show them again</button></p>}
      {deck.cards.length === 0 && <p className="empty">Nothing to cut yet.</p>}
    </div>
  )
}
