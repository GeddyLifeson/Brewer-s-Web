import { useMemo, useState } from 'react'
import { grab, peeks } from './drag'
import { useCard } from './engine'
import { Strip } from './pieces'
import { change, newTag, useStore } from './store'
import type { Analysis, Deck, Tag } from './types'

type By = 'role' | 'type' | 'cost'
const TYPES = ['Creature', 'Planeswalker', 'Battle', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Land']
type Only = { g: string; by: 'type' | 'cost' }

/** Stacks of name strips. Drag a card to another stack to move it, or a stack by its name to reorder. */
export function Cards({ deck, a, open }: { deck: Deck; a: Analysis; open: (i: number) => void }) {
  const wrong = useMemo(() => new Map(a.problems.flatMap(p => p.cards.map(c => [c, p.text] as [number, string]))), [a])
  const [by, setBy] = useState<By>('role')
  const [deep, setDeep] = useState<Set<string>>(new Set())
  const [unowned, setUnowned] = useState(false)
  const [fresh, setFresh] = useState('')
  const counts = useMemo(() => new Map(deck.cards), [deck.cards])
  const same = { counts, open, unowned, wrong, notes: deck.notes }
  const place = (id: string) => {
    const k = deck.order.indexOf(id)
    return k < 0 ? 99 : k
  }
  const stacks: { id: string; draw: React.ReactNode }[] = [
    ...deck.tags.map(t => ({ id: 'tag:' + t.id, draw: <Own key={t.id} t={t} fresh={fresh === t.id} {...same} /> })),
    ...a.roles.filter(r => r.cards.length > 0 || r.target > 0).map(r => {
      const fine = r.fine.filter(f => f[2].length > 0)
      const isOpen = deep.has(r.id)
      return {
        id: 'role:' + r.id,
        draw: (
          <Stack key={r.id} id={'role:' + r.id} name={r.name} note={r.target ? `${Math.max(r.have, r.cards.length)} of ${r.target}` : String(Math.max(r.have, r.cards.length))} list={isOpen ? [] : r.cards} {...same}
            right={fine.length > 1 && <button className="link" onClick={() => setDeep(s => (s.has(r.id) ? new Set([...s].filter(x => x !== r.id)) : new Set([...s, r.id])))}>{isOpen ? 'Together' : 'Finer'}</button>}>
            {isOpen && fine.map(([id, name, cards]) => <Stack key={id} name={name} list={cards} from={'role:' + r.id} {...same} sub />)}
          </Stack>
        ),
      }
    }),
  ].map((s, k) => ({ ...s, k })).sort((x, y) => place(x.id) - place(y.id) || x.k - y.k)
  const rest = deck.cards.map(c => c[0]).filter(c => !a.roles.some(r => r.cards.includes(c)) && !deck.tags.some(t => t.cards.includes(c)))
  return (
    <div className="cards-view">
      <div className="chips controls">
        {(['role', 'type', 'cost'] as By[]).map(b => <button key={b} aria-pressed={by === b} onClick={() => setBy(b)}>{{ role: 'By tag', type: 'By type', cost: 'By cost' }[b]}</button>)}
        <button aria-pressed={unowned} onClick={() => setUnowned(!unowned)}>Not owned</button>
        {by === 'role' && <button onClick={() => setFresh(newTag())}>New tag</button>}
      </div>
      <div className="stacks">
        {deck.commanders.length > 0 && <Stack name="Commander" list={deck.commanders} {...same} unowned={false} />}
        {by === 'role' ? (
          <>{stacks.map(s => s.draw)}<Stack name="Everything else" list={rest} {...same} /></>
        ) : (
          (by === 'type' ? TYPES : ['0', '1', '2', '3', '4', '5', '6', '7+', 'Land']).map(g => <Stack key={g} name={by === 'cost' && g !== 'Land' ? `${g} mana` : g} list={deck.cards.map(c => c[0])} {...same} only={{ g, by }} />)
        )}
        {deck.maybe.length > 0 && <Stack name="Maybe" list={deck.maybe} {...same} />}
      </div>
    </div>
  )
}

type Same = { counts: Map<number, number>; open: (i: number) => void; unowned: boolean; wrong: Map<number, string>; notes: Record<number, string> }

function Own({ t, fresh, ...same }: Same & { t: Tag; fresh: boolean }) {
  const set = (f: (t: Tag) => Partial<Tag>) => change(d => ({ tags: d.tags.map(x => (x.id === t.id ? { ...x, ...f(x) } : x)) }))
  return (
    <Stack id={'tag:' + t.id} name={t.name} note={String(t.cards.length)} list={t.cards} {...same} own
      title={<input className="rename" aria-label="Tag name" defaultValue={t.name} autoFocus={fresh} onFocus={e => e.target.select()} onPointerDown={e => e.stopPropagation()} onBlur={e => e.target.value.trim() && e.target.value !== t.name && set(() => ({ name: e.target.value.trim() }))} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />}
      right={<button className="link" onClick={() => change(d => ({ tags: d.tags.filter(x => x.id !== t.id) }))}>Remove</button>}>
      {t.cards.length === 0 && <p className="hole">Drag cards here</p>}
    </Stack>
  )
}

function Stack({ id, name, note, list, from, counts, open, unowned, wrong, notes, right, sub, own, title, children, only }: Same & {
  id?: string; name: string; note?: string; list: number[]; from?: string; right?: React.ReactNode; sub?: boolean; own?: boolean; title?: React.ReactNode; children?: React.ReactNode; only?: Only
}) {
  if (list.length === 0 && !children && !note) return null
  return (
    <section className={(sub ? 'stack sub' : 'stack') + (own ? ' own-tag' : '')} data-drop={id} data-name={name}>
      <h3 {...(id ? { ...grab({ stack: id, name }), className: 'handle' } : {})}>{title ?? name}{note && <small>{note}</small>}{right}</h3>
      {list.map(i => <Row key={i} i={i} n={counts.get(i)} only={only} unowned={unowned} from={from ?? id} open={open} wrong={wrong.get(i)} note={notes[i]} />)}
      {children}
    </section>
  )
}

function Row({ i, n, only, unowned, from, open, wrong, note }: { i: number; n?: number; only?: Only; unowned: boolean; from?: string; open: (i: number) => void; wrong?: string; note?: string }) {
  const c = useCard(i)
  const { owned } = useStore()
  if (!c || (unowned && owned.has(c.id))) return null
  if (only) {
    const land = /\bLand\b/.test(c.y.split('//')[0])
    const type = land ? 'Land' : (TYPES.find(t => c.y.split('//')[0].includes(t)) ?? 'Artifact')
    const mine = only.by === 'type' ? type : land ? 'Land' : c.v >= 7 ? '7+' : String(Math.floor(c.v))
    if (mine !== only.g) return null
  }
  return <div data-drop={'swap:' + i} data-strip={i} {...grab({ card: i, from })} {...peeks(i)}><Strip i={i} n={n} onClick={() => open(i)} wrong={wrong} note={note} /></div>
}
