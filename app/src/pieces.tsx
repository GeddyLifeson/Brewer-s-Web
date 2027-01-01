import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { picture, useCard } from './engine'
import { sound } from './feel'
import { store, useStore } from './store'
import type { Card, Why } from './types'

/** Mana as plain letters in coloured discs: our own drawing, not the game's symbols. */
export function Mana({ cost }: { cost: string }) {
  const parts = cost.match(/\{[^}]+\}|\/\//g) ?? []
  return (
    <span className="mana" role="img" aria-label={cost || 'no cost'}>
      {parts.map((p, i) => {
        const t = p.replace(/[{}]/g, '')
        const color = /[WUBRG]/.exec(t)?.[0] ?? 'N'
        return p === '//' ? <i key={i}>/</i> : <b key={i} className={'m' + color}>{t}</b>
      })}
    </span>
  )
}

const PETALS: [number, string][] = [[-72, 'turq'], [72, 'turq'], [-37, 'must'], [37, 'must'], [0, 'tang']]
/** Our sign: a lotus with two moons. It opens petal by petal as things arrive; without a share it breathes. */
export function Lotus({ share }: { share?: number }) {
  return (
    <svg className={share === undefined ? 'lotus small' : 'lotus'} viewBox="0 0 300 210" aria-hidden="true">
      <circle className="halo" cx="150" cy="105" r="80" />
      <g transform="rotate(-24 150 105)"><ellipse cx="150" cy="105" rx="136" ry="42" /><circle className="moon" r="8" /></g>
      <g transform="rotate(24 150 105)"><ellipse cx="150" cy="105" rx="136" ry="42" /><circle className="moon two" r="6" /></g>
      <circle className="eye" cx="150" cy="105" r="54" />
      <g transform="translate(150 145) scale(.28)">
        {PETALS.map(([a, c], k) => <path key={a} d="M0 0C-78-88-58-214 0-272 58-214 78-88 0 0Z" style={{ fill: `var(--${c})`, rotate: `${share === undefined || share >= (a ? (Math.abs(a) > 40 ? 0.66 : 0.33) : 0) ? a : 0}deg`, transitionDelay: `${k * 50}ms` }} />)}
      </g>
    </svg>
  )
}

/** The whole card, never cropped or drawn over. Falls back to words when there is no picture. */
export function Picture({ i, onClick, big, back }: { i: number; onClick?: () => void; big?: boolean; back?: boolean }) {
  const c = useCard(i)
  const { size } = useStore()
  const [lost, setLost] = useState(false)
  useEffect(() => setLost(false), [i, back])
  const body = !c ? (
    <span className="words" />
  ) : lost ? (
    <span className="words">
      <strong>{c.n}</strong>
      <Mana cost={c.m} />
      <small>{c.y}</small>
      <span>{c.x}</span>
      {c.p != null && <strong>{c.p}/{c.t}</strong>}
    </span>
  ) : (
    <img crossOrigin="anonymous" loading="lazy" decoding="async" draggable={false} src={picture(c, big ? 'readable' : size, back)} alt={c.n} onError={() => setLost(true)} />
  )
  return onClick ? (
    <button className="card" onClick={onClick} aria-label={c?.n}>{body}</button>
  ) : (
    <span className="card">{body}</span>
  )
}

export function Name({ i }: { i: number }) {
  return <>{useCard(i)?.n.split(' // ')[0] ?? '…'}</>
}

export function Names({ list, most = 4, open }: { list: number[]; most?: number; open?: (i: number) => void }) {
  return (
    <span className="names">
      {list.slice(0, most).map((i, k) => (
        <Fragment key={i}>
          <span>{open ? <button className="link" onClick={() => open(i)}><Name i={i} /></button> : <Name i={i} />}{k < Math.min(most, list.length) - 1 && ','}</span>{' '}
        </Fragment>
      ))}
      {list.length > most && `and ${list.length - most} more`}
    </span>
  )
}

export const WhyLine = ({ w, open }: { w: Why; open?: (i: number) => void }) => (
  <p className="why">{w.text}{w.cards.length > 0 && <>. <Names list={w.cards} most={3} open={open} /></>}</p>
)

/** A name strip we draw ourselves: cards in a stack show as these. */
export function Strip({ i, n, onClick, right, lit, wrong, note }: { i: number; n?: number; onClick: () => void; right?: ReactNode; lit?: boolean; wrong?: string; note?: string }) {
  const c = useCard(i)
  const { owned } = useStore()
  return (
    <button className={'strip' + (lit ? ' lit' : '')} onClick={onClick} style={{ '--k': tint(c) } as React.CSSProperties}>
      {n !== undefined && n > 1 && <em>{n}</em>}
      <span>{c?.n ?? '…'}</span>
      {wrong && <small className="bad" title={wrong}>{wrong.startsWith('Banned') ? 'banned' : 'not allowed'}</small>}
      {note && <small title={note}>note</small>}
      {c && owned.has(c.id) && <small className="own" title="You own this">own</small>}
      {right ?? <Mana cost={c?.m ?? ''} />}
    </button>
  )
}
const tint = (c?: Card) => {
  const l = c ? [...new Set((c.m.match(/[WUBRG]/g) ?? c.c.match(/[WUBRG]/g) ?? []) as string[])] : []
  return l.length === 0 ? 'var(--mN)' : l.length > 1 ? 'var(--gold)' : `var(--m${l[0]})`
}

export function Sheet({ title, close, children, wide }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    box.current?.showModal()
    sound('open')
    return () => sound('close')
  }, [])
  return (
    <dialog ref={box} className={wide ? 'sheet wide' : 'sheet'} aria-label={title} onClose={close} onClick={e => e.target === box.current && close()}>
      <header>
        <h2>{title}</h2>
        <button className="plain" onClick={close}>Close</button>
      </header>
      <div className="sheet-body">{children}</div>
    </dialog>
  )
}

let toastNow: (t: { text: string; act?: [string, () => void] } | null) => void = () => {}
export const toast = (text: string, act?: [string, () => void]) => toastNow({ text, act })
export function Toast() {
  const [t, set] = useState<{ text: string; act?: [string, () => void] } | null>(null)
  toastNow = set
  useEffect(() => {
    if (!t) return
    const k = setTimeout(() => set(null), 5000)
    return () => clearTimeout(k)
  }, [t])
  return (
    <div className="toast" role="status" aria-live="polite">
      {t && <p key={t.text}><svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="M0-50Q3.5-3.5 50 0 3.5 3.5 0 50-3.5 3.5-50 0-3.5-3.5 0-50Z" /></svg>{t.text}{t.act && <button className="link" onClick={() => (t.act![1](), set(null))}>{t.act[0]}</button>}</p>}
    </div>
  )
}

export const percent = (x: number) => Math.round(x * 100) + '%'
/** "7 in 10" reads faster than a percentage at the table. */
export const inTen = (x: number) => (x > 0.95 && x < 1 ? 'almost always' : x < 0.05 && x > 0 ? 'hardly ever' : Math.round(x * 10) + ' in 10')

export async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast(done)
  } catch {
    const a = document.createElement('textarea')
    a.value = text
    document.body.append(a)
    a.select()
    document.execCommand('copy')
    a.remove()
    toast(done)
  }
}
export function download(name: string, text: string, type = 'text/plain') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
export const owned = (c?: Card) => !!c && store.owned.has(c.id)
