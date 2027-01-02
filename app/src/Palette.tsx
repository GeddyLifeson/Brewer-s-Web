import { useEffect, useRef, useState } from 'react'
import { web } from './drag'
import { need, useAsk, useCard } from './engine'
import { sound } from './feel'
import { Strip, toast } from './pieces'
import { add, has, pairs, PAIRS, setCommander, undo } from './store'
import type { Analysis, Deck, Found } from './types'

/** Type a card's name anywhere: Enter adds it, or glides the web to it when it is already in. */
export function Palette({ deck, a, start, mine, close, toWeb }: { deck: Deck; a?: Analysis; start: string; mine: boolean; close: () => void; toWeb: () => void }) {
  const [text, setText] = useState(start)
  const [at, setAt] = useState(0)
  const box = useRef<HTMLInputElement>(null)
  const { out } = useAsk<Found>('search', { text, take: mine ? 400 : 8, within: deck.commanders.length ? a?.identity : null }, undefined, text.trim().length > 0)
  // A second commander may bring colours of its own.
  const boss = useCard(deck.commanders.length === 1 ? deck.commanders[0] : -1)
  const { out: more } = useAsk<Found>('search', { text: `${text} ${PAIRS}`, take: 30 }, undefined, !mine && !!boss && text.trim().length > 1)
  const [second, setSecond] = useState<number[]>([])
  useEffect(() => void (more && boss ? need(more.cards).then(l => setSecond(l.filter(c => pairs(boss, c)).map(c => c.i).slice(0, 3))) : setSecond([])), [more, boss])
  const list = (out?.cards ?? []).filter(c => !mine || has(deck, c)).slice(0, 8)
  useEffect(() => box.current?.setSelectionRange(99, 99), [])
  useEffect(() => setAt(0), [text])
  const go = (c: number) => {
    if (has(deck, c)) {
      toWeb()
      close()
      // The web may have to open first.
      const look = (n: number) => void (web.show?.(c) || (n && setTimeout(() => look(n - 1), 80)))
      return look(12)
    }
    add(c)
    sound('add')
    toast('Added', ['Undo', undo])
    setText('')
    box.current?.focus()
  }
  return (
    <div className="palette-back" onPointerDown={e => e.target === e.currentTarget && close()}>
      <div className="palette" role="dialog" aria-label={mine ? 'Find a card in the web' : 'Add a card'}>
        <input
          ref={box} autoFocus type="search" value={text} placeholder={mine ? 'Find a card in this deck' : 'Card name to add, or one to find'} aria-label="Card name" autoComplete="off" autoCorrect="off" enterKeyHint="go"
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Escape') close()
            else if (e.key === 'ArrowDown') setAt(k => Math.min(list.length - 1, k + 1))
            else if (e.key === 'ArrowUp') setAt(k => Math.max(0, k - 1))
            else if (e.key === 'Enter' && list[at] !== undefined) go(list[at])
            else return
            e.preventDefault()
            e.stopPropagation()
          }}
        />
        <div>{text && list.map((c, k) => <Strip key={c} i={c} lit={k === at} onClick={() => go(c)} right={<small>{has(deck, c) ? 'Show' : 'Add'}</small>} />)}</div>
        {text && second.length > 0 && <div><small>Can lead with {boss?.n}</small>{second.map(c => <Strip key={c} i={c} onClick={() => (setCommander(c, true), sound('add'), toast('They lead together', ['Undo', undo]), close())} right={<small>Second commander</small>} />)}</div>}
        {text && out && list.length === 0 && second.length === 0 && <p className="empty">{mine ? 'Not in this deck.' : 'No such card in your colours.'}</p>}
        <button className="plain" onClick={close}>Close</button>
      </div>
    </div>
  )
}
