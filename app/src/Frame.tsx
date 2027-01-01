import { useEffect, useRef, useState, type ReactNode } from 'react'
import { keyboard, MENUS, on, read, run } from './commands'
import { card, useCard, useStatus } from './engine'
import { Sheet } from './pieces'
import { program } from './program'
import { useStore } from './store'
import { mask, table } from './theme'

/** A colour the way Windows wants it, whatever form the style sheet used. */
function plain(color: string) {
  const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')!
  c.fillStyle = color
  c.fillRect(0, 0, 1, 1)
  return '#' + [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => x.toString(16).padStart(2, '0')).join('')
}

/** The program's window: caption with menus, the screen, and a status line. */
export function Frame({ children }: { children: ReactNode }) {
  const s = useStatus()
  const { now, decks, light, loaded } = useStore()
  const boss = useCard(now?.commanders[0] ?? -1)
  const [menu, setMenu] = useState<number | null>(null)
  const [sheet, setSheet] = useState('')
  const [online, setOnline] = useState(navigator.onLine)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const name = now ? now.name || boss?.n.split(/,| \/\/ /)[0] || 'New deck' : ''

  useEffect(() => on('frame', setSheet), [])
  useEffect(() => {
    const net = () => setOnline(navigator.onLine)
    const over = (e: DragEvent) => e.dataTransfer?.types.includes('Files') && e.preventDefault()
    const drop = (e: DragEvent) => {
      const f = e.dataTransfer?.files[0]
      if (!f) return
      e.preventDefault()
      void f.text().then(t => read(f.name, t))
    }
    addEventListener('online', net)
    addEventListener('offline', net)
    addEventListener('keydown', keyboard, true)
    addEventListener('dragover', over)
    addEventListener('drop', drop)
    return () => (removeEventListener('online', net), removeEventListener('offline', net), removeEventListener('keydown', keyboard, true), removeEventListener('dragover', over), removeEventListener('drop', drop))
  }, [])
  useEffect(() => {
    // Both the cards and the saved decks: a file opened earlier would be overwritten by the last deck.
    if (!s.ready || !loaded) return
    program!.onFile(f => void read(f.name, f.text))
  }, [s.ready, loaded])
  // Windows draws the three window buttons, in the colours of this table.
  useEffect(() => {
    const paint = () => box.current && program!.colors(plain(getComputedStyle(box.current).backgroundColor), plain(getComputedStyle(box.current).color))
    paint()
    const night = matchMedia('(prefers-color-scheme: dark)')
    night.addEventListener('change', paint)
    return () => night.removeEventListener('change', paint)
  }, [boss, light, now?.id])
  useEffect(() => void (document.title = name ? `${name} - Lotusweft` : 'Lotusweft'), [name])

  useEffect(() => {
    if (menu === null) return
    list.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
    const off = (e: PointerEvent) => !(e.target as Element).closest('.dropdown, .caption') && setMenu(null)
    const keys = (e: KeyboardEvent) => {
      const items = [...(list.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])]
      const k = items.indexOf(document.activeElement as HTMLButtonElement)
      if (e.key === 'Escape') setMenu(null)
      else if (e.key === 'ArrowDown') items[(k + 1) % items.length]?.focus()
      else if (e.key === 'ArrowUp') items[(k - 1 + items.length) % items.length]?.focus()
      else if (e.key === 'ArrowRight') setMenu((menu + 1) % MENUS.length)
      else if (e.key === 'ArrowLeft') setMenu((menu - 1 + MENUS.length) % MENUS.length)
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    addEventListener('pointerdown', off, true)
    addEventListener('keydown', keys, true)
    return () => (removeEventListener('pointerdown', off, true), removeEventListener('keydown', keys, true))
  }, [menu])

  const m = s.manifest
  const tops = useRef<(HTMLButtonElement | null)[]>([])
  return (
    <div className="frame" ref={box} style={table(mask((now && card(now.commanders[0] ?? -1)?.c) ?? ''))}>
      <header className="caption">
        <img src="./icon-192.png" alt="" />
        {MENUS.map(([n], k) => <button key={n} ref={el => void (tops.current[k] = el)} aria-haspopup="menu" aria-expanded={menu === k} onClick={() => setMenu(menu === k ? null : k)} onPointerEnter={() => menu !== null && setMenu(k)}>{n}</button>)}
        <b>{name ? `${name} - Lotusweft` : 'Lotusweft'}</b>
      </header>
      {menu !== null && (
        <div className="dropdown" role="menu" ref={list} style={{ left: tops.current[menu]?.offsetLeft }}>
          {MENUS[menu][1].map((c, k) => (c ? <button key={c.id} role="menuitem" disabled={!s.ready || !(c.when?.() ?? true)} onClick={() => (setMenu(null), run(c.id))}>{c.name}{c.keys && <kbd>{c.keys}</kbd>}</button> : <hr key={k} />))}
        </div>
      )}
      {children}
      <footer className="status">
        <span>{now ? 'Saved on this PC' : `${decks.length} deck${decks.length === 1 ? '' : 's'} on this PC`}</span>
        <span>{m ? `${m.counts.cards.toLocaleString()} cards, updated ${new Date(m.built).toLocaleDateString()}` : 'Opening your cards'}</span>
        <span>{online ? 'Online' : 'Offline, everything still works'}</span>
        <span>Version {program!.version}</span>
      </footer>
      {sheet === 'keys' && (
        <Sheet title="Keyboard shortcuts" close={() => setSheet('')}>
          <dl className="keys">{[...MENUS.flatMap(x => x[1]).flatMap(c => (c?.keys ? [[c.name, c.keys]] : [])), ['Start typing a card’s name to add it', 'Any letter'], ['Add, pass or keep the first idea for later', 'Right, left, up']].map(([a, b]) => [<dt key={a}>{a}</dt>, <dd key={b}><kbd>{b}</kbd></dd>])}</dl>
        </Sheet>
      )}
      {sheet === 'about' && (
        <Sheet title="About Lotusweft" close={() => setSheet('')}>
          <p>Lotusweft for Windows, version {program!.version}. Open source under the MIT licence.</p>
          <p>Lotusweft is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.</p>
          <div className="acts"><button onClick={() => run('update')}>Check for updates</button><button onClick={() => program!.outside('https://lotusweft.com/about')}>lotusweft.com</button></div>
        </Sheet>
      )}
    </div>
  )
}
