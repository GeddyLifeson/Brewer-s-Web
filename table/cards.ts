import { HERE, STORE, NOW } from './shim'
declare const __BUILT__: string, __CARDS__: string
// The lab uses the same card file, so it has a version of its own.
const version = (f: string) => (f.startsWith('cards.') ? __CARDS__ : __BUILT__)
import type { Seat } from './Table'

// Only the cards in this game are unpacked: about 400 of 35,000, so a phone can hold them.
type Index = { first: string[]; at: number[] }
const HELP = ['island', 'swamp', 'forest', 'mountain', 'plains', 'wastes', 'snow-covered island', 'snow-covered swamp', 'snow-covered forest', 'snow-covered mountain', 'snow-covered plains']

async function pick(name: string, keys: string[]) {
  const at = (f: string) => fetch(`${HERE}${f}?v=${version(f)}`).then(r => { if (!r.ok) throw new Error(`${f} is missing`); return r })
  const [index, blob] = await Promise.all([real(`${name}.index`) as Promise<Index>, at(`${name}.bin`).then(r => r.blob())])
  const out: Record<string, unknown> = {}
  const open = new Map<number, Promise<Record<string, unknown>>>()
  await Promise.all(keys.map(async k => {
    const n = Math.max(0, index.first.findLastIndex(f => f <= k))
    if (!open.has(n)) open.set(n, new Response(blob.slice(index.at[n], index.at[n + 1]).stream().pipeThrough(new DecompressionStream('gzip'))).json())
    const c = (await open.get(n))![k]
    if (c) out[k] = c
  }))
  return out
}
const real = (f: string) => fetch(`${HERE}${f}?v=${version(f)}`).then(r => r.json())

const LAND: Record<string, string> = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' }

/** Puts this game's cards and pictures where the table looks for them. Gives back every deck ready to
 *  play: cards the engine does not know are left out, and basic lands fill any gap up to 100. */
export async function prepare(seats: Seat[]) {
  const names = [...new Set(seats.flatMap(s => [...s.commander, ...s.main.map(x => x[0])]))]
  const faces = (n: string) => n.toLowerCase().split(' // ')
  const keys = [...new Set([...HELP, ...names.flatMap(faces)])]
  const [cards, pictures, tokens] = await Promise.all([pick('cards', keys), pick('pictures', keys), real('tokens.index')])
  // The engine gives every card's stable number, which finds the picture of either side.
  for (const p of Object.values(pictures) as { oracle_id: string }[]) pictures[p.oracle_id] = p
  const store = await caches.open(STORE)
  const put = (f: string, body: unknown) => store.put(NOW + f, new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }))
  await Promise.all([put('card-data.json', cards), put('scryfall-data.json', { ...pictures, ...tokens }), put('decks.json', {}), put('scryfall-printings.json', {})])
  const known = (n: string) => !!cards[faces(n)[0]]
  return seats.map(s => {
    const commander = s.commander.filter(known)
    const main = new Map(s.main.filter(([n]) => known(n)))
    const colours = [...new Set(commander.flatMap(n => (pictures[faces(n)[0]] as { color_identity?: string[] } | undefined)?.color_identity ?? []))]
    const lands = colours.length ? colours.map(c => LAND[c]) : ['Wastes']
    const gap = 100 - commander.length - [...main.values()].reduce((a, b) => a + b, 0)
    for (let k = 0; k < gap; k++) main.set(lands[k % lands.length], (main.get(lands[k % lands.length]) ?? 0) + 1)
    return { commander, main: [...main].map(([name, count]) => ({ name, count })) }
  })
}
