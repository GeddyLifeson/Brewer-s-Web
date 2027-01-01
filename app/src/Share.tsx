import { useEffect, useState } from 'react'
import income from '../../pages/income.json'
import { need, picture, status } from './engine'
import { Names, copy, download, toast } from './pieces'
import { backups, change, dropVersion, has, link, saveVersion, versions, type Version, store, useStore } from './store'
import type { Deck } from './types'

export async function asText(d: Deck) {
  await need([...d.commanders, ...d.cards.map(c => c[0]), ...d.maybe])
  const { card } = await import('./engine')
  const n = (i: number) => card(i)!.n
  const part = (name: string, rows: string[]) => (rows.length ? `${name}\n${rows.join('\n')}\n\n` : '')
  return (part('Commander', d.commanders.map(c => '1 ' + n(c))) + part('Deck', d.cards.map(([c, k]) => `${k} ${n(c)}`).sort((a, b) => a.slice(2).localeCompare(b.slice(2)))) + part('Maybeboard', d.maybe.map(c => '1 ' + n(c)))).trim() + '\n'
}

/** A Tabletop Simulator saved object: one pile for the commander, one for the deck. */
export async function asTable(d: Deck) {
  const cards = await need([...d.commanders, ...d.cards.map(c => c[0])])
  const byId = new Map(cards.map(c => [c.i, c]))
  const back = 'https://backs.scryfall.io/large/0/a/0aeebaf5-8c7d-4636-9e82-8c27447861f7.jpg'
  const url = (i: number, side: boolean) => picture(byId.get(i)!, 'readable', side).replace('/display/', '/large/').replace('.webp', '.jpg')
  const place = (x: number, up: boolean) => ({ posX: x, posY: 1, posZ: 0, rotX: 0, rotY: 180, rotZ: up ? 0 : 180, scaleX: 1, scaleY: 1, scaleZ: 1 })
  const one = (i: number, k: number, x: number, up: boolean): any => {
    const c = byId.get(i)!
    const face = (side: boolean, key: number) => ({
      Name: 'Card', Transform: place(x, up), Nickname: side ? (c.f[1]?.n ?? c.n) : c.n, Description: (side ? c.f[1]?.x : c.f[0]?.x ?? c.x) ?? '', CardID: key * 100,
      CustomDeck: { [key]: { FaceURL: url(i, side), BackURL: back, NumWidth: 1, NumHeight: 1, BackIsHidden: true, UniqueBack: false } },
    })
    return c.ib ? { ...face(false, k), States: { 2: face(true, k + 1000) } } : face(false, k)
  }
  const pile = (list: number[], from: number, x: number, up: boolean) => {
    const all = list.map((i, k) => one(i, from + k, x, up))
    if (all.length === 1) return all[0]
    return { Name: 'DeckCustom', Transform: place(x, up), Nickname: d.name, DeckIDs: all.map(c => c.CardID), CustomDeck: Object.assign({}, ...all.map(c => c.CustomDeck)), ContainedObjects: all }
  }
  const main = d.cards.flatMap(([c, n]) => Array<number>(n).fill(c))
  const out = [...(d.commanders.length ? [pile(d.commanders, 1, 4, true)] : []), ...(main.length ? [pile(main, 11, 0, false)] : [])]
  return JSON.stringify({ SaveName: d.name || 'Commander deck', ObjectStates: out })
}

export function Share({ deck }: { deck: Deck }) {
  const { owned } = useStore()
  const [url, setUrl] = useState('')
  const [old, setOld] = useState<Awaited<ReturnType<typeof backups>>>([])
  const [buy, setBuy] = useState('')
  const name = (deck.name || 'deck').replace(/[^\w -]/g, '')
  useEffect(() => {
    void link(deck).then(setUrl)
    void backups(deck.id).then(setOld)
  }, [deck])
  const shopping = async () => {
    const list = await need([...deck.commanders, ...deck.cards.map(c => c[0])])
    const count = new Map(deck.cards)
    return list.filter(c => !owned.has(c.id) && !/^Basic/.test(c.y)).map(c => `${count.get(c.i) ?? 1} ${c.n}`).join('\n')
  }
  // Made ahead of the tap: phones block a new tab that opens after waiting.
  useEffect(() => {
    if (income.shop) void shopping().then(l => setBuy(income.shop + encodeURIComponent('https://www.tcgplayer.com/massentry?productline=Magic&c=' + encodeURIComponent(l.replaceAll(/ \/\/ .*$/gm, '').split('\n').join('||')))))
  }, [deck, owned])
  return (
    <div className="share">
      <section>
        <h2>Share</h2>
        <p>The link holds the whole deck. Nothing is uploaded, and it opens for anyone.</p>
        <input readOnly value={url} aria-label="Link to this deck" onFocus={e => e.target.select()} />
        <div className="acts">
          <button className="main" onClick={() => copy(url, 'Link copied')}>Copy the link</button>
          {'share' in navigator && <button onClick={() => navigator.share({ title: deck.name || 'Commander deck', url }).catch(() => {})}>Send it</button>}
        </div>
      </section>
      <Versions deck={deck} />
      <section>
        <h2>Take it with you</h2>
        <div className="acts">
          <button onClick={async () => copy(await asText(deck), 'List copied')}>Copy as text</button>
          <button onClick={async () => download(name + '.txt', await asText(deck))}>Save as text</button>
          <button onClick={async () => download(name + '.json', await asTable(deck), 'application/json')}>Save for Tabletop Simulator</button>
        </div>
        <p>Tabletop Simulator: put the file in Documents, My Games, Tabletop Simulator, Saves, Saved Objects.</p>
      </section>
      <section>
        <h2>Shopping list</h2>
        <p>Every card you have not marked as owned, without basic lands.</p>
        <div className="acts">
          <button onClick={async () => copy((await shopping()) || 'Nothing to buy', 'Shopping list copied')}>Copy the shopping list</button>
          {income.shop && <a className="button" href={buy} target="_blank" rel="sponsored noopener">Buy on TCGplayer</a>}
          <button onClick={async () => { const l = await need([...deck.commanders, ...deck.cards.map(c => c[0])]); l.forEach(c => store.owned.add(c.id)); const { own } = await import('./store'); await own(l[0].id, true); toast('Marked as owned') }}>I own this whole deck</button>
        </div>
      </section>
      {income.shop && <p><small>The TCGplayer link is paid: we get a share when you buy, at no cost to you.</small></p>}
      <Keep deck={deck} />
      {old.length > 0 && (
        <section>
          <h2>Earlier versions</h2>
          <p>Saved by themselves while you work.</p>
          <ul>{old.map(o => <li key={o.when}>{new Date(o.when).toLocaleString()} <button className="link" onClick={async () => { const d = await o.deck(); change(() => d); toast('Earlier version restored') }}>Go back to this</button></li>)}</ul>
        </section>
      )}
    </div>
  )
}

/** Named versions, each with what changed since. */
function Versions({ deck }: { deck: Deck }) {
  const [list, setList] = useState<(Version & { old: Deck })[]>([])
  const [name, setName] = useState('')
  const load = async () => setList(await Promise.all((await versions(deck.id)).map(async v => ({ ...v, old: await v.deck() }))))
  useEffect(() => void load(), [deck.id])
  return (
    <section>
      <h2>Versions</h2>
      <p>Give this version a name before a big change. You can always come back to it.</p>
      <form className="acts" onSubmit={async e => (e.preventDefault(), await saveVersion(name.trim() || new Date().toLocaleDateString()), setName(''), await load(), toast('Version saved'))}>
        <input aria-label="Name of this version" placeholder="Before the big cut" value={name} onChange={e => setName(e.target.value)} />
        <button className="main">Save version</button>
      </form>
      {list.map(v => {
        const added = deck.cards.map(c => c[0]).filter(c => !has(v.old, c))
        const gone = v.old.cards.map(c => c[0]).filter(c => !has(deck, c))
        return (
          <div className="version" key={v.key}>
            <p><strong>{v.name}</strong> <small>{new Date(v.when).toLocaleString()}</small></p>
            {added.length + gone.length === 0 ? <p>The same cards as now.</p> : <>{added.length > 0 && <p>Since then, in: <Names list={added} most={8} /></p>}{gone.length > 0 && <p>Out: <Names list={gone} most={8} /></p>}</>}
            <div className="acts"><button onClick={() => (change(() => ({ ...v.old, id: deck.id, name: deck.name })), toast(`Back to ${v.name}`))}>Go back to it</button><button className="plain" onClick={async () => (await dropVersion(v.key), load())}>Delete</button></div>
          </div>
        )
      })}
    </section>
  )
}

/** Saves the pictures of this deck, one at a time. */
function Keep({ deck }: { deck: Deck }) {
  const [done, setDone] = useState<number | null>(null)
  const go = async () => {
    const list = await need([...deck.commanders, ...deck.cards.map(c => c[0])])
    const shelf = await caches.open('pictures')
    for (const [k, c] of list.entries()) {
      setDone(k)
      for (const url of [picture(c, 'small'), picture(c, 'readable'), ...(c.ib ? [picture(c, 'readable', true)] : [])]) {
        if (await shelf.match(url)) continue
        const r = await fetch(url).catch(() => null)
        if (!r) return (setDone(null), toast('The pictures stopped loading. Try again when you are online.'))
        if (r.ok) await shelf.put(url, r)
        await new Promise(ok => setTimeout(ok, 120))
      }
    }
    setDone(null)
    toast('Every picture of this deck is on this device')
  }
  if (!('caches' in window) || !status.manifest) return null
  return (
    <section>
      <h2>Pictures without internet</h2>
      <p>Every picture you have seen is kept. This saves the rest of this deck too, in both sizes.</p>
      <button disabled={done !== null} onClick={go}>{done === null ? 'Save this deck’s pictures' : `Saving ${done + 1} of ${deck.cards.length + deck.commanders.length}`}</button>
    </section>
  )
}
