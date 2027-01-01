// The full rules engine. Loaded only when somebody opens the lab, with only the cards it needs.
const say = (m: unknown) => postMessage(m)
let base = ''
// A new build of the lab gets a new address, so the kept copy is used until then.
const at = (f: string) => `${base}lab/${f}?v=${__LAB__}`
// The cards are shared with the game table.
const cards = (f: string) => `${base}play/${f}?v=${__CARDS__}`
declare const __LAB__: string, __CARDS__: string
let Lab: any
let index: { first: string[]; at: number[] }
let blob: Blob
const blocks = new Map<number, Record<string, unknown>>()
const HELP = ['island', 'swamp', 'forest', 'mountain', 'plains', 'wastes', 'lightning helix', 'opt', 'raise the alarm', 'scar', "mons's goblin raiders", 'woodland changeling', 'nyxborn courser', 'wall of wood', 'ornithopter']
let lab: any
let inside = ''

async function start() {
  if (Lab) return
  say({ loading: 'Fetching the rules engine' })
  const js = at('brewers_lab.js')
  const [m, i, b] = await Promise.all([import(/* @vite-ignore */ js), fetch(cards('cards.index')).then(r => r.json()), fetch(cards('cards.bin')).then(r => r.blob())])
  // Shipped packed, so it is a 20 MB download wherever the site is hosted.
  const packed = await fetch(at('brewers_lab.wasm.gz'))
  if (!packed.ok) throw new Error('the rules engine could not be fetched')
  const open = new Response(packed.body!.pipeThrough(new DecompressionStream('gzip')), { headers: { 'content-type': 'application/wasm' } })
  await m.default({ module_or_path: open })
  index = i
  blob = b
  Lab = m.LabEngine
  say({ loading: '' })
}

async function open(names: string[]) {
  const keys = [...new Set([...HELP, ...names.map(n => n.toLowerCase())])].sort()
  const key = keys.join('|')
  if (lab && inside === key) return
  const out: Record<string, unknown> = {}
  for (const k of keys) {
    let n = index.first.findLastIndex(f => f <= k)
    if (n < 0) n = 0
    if (!blocks.has(n)) blocks.set(n, await new Response(blob.slice(index.at[n], index.at[n + 1]).stream().pipeThrough(new DecompressionStream('gzip'))).json())
    const c = blocks.get(n)![k]
    if (c) out[k] = c
  }
  lab?.free?.()
  lab = new Lab(new TextEncoder().encode(JSON.stringify(out)))
  inside = key
}

onmessage = async ({ data }) => {
  try {
    base = data.base
    await start()
    if (data.prove) {
      for (const [k, r] of data.prove.entries()) {
        await open([...r.cards.map((c: { name: string }) => c.name), ...(r.against ?? []), ...(r.commander ? [r.commander] : [])])
        say({ k, out: JSON.parse(lab.prove(JSON.stringify(r))) })
      }
    } else if (data.game) {
      const g = data.game
      await open(g.seats.flatMap((s: { commander: string[]; main: string[] }) => [...s.commander, ...s.main]))
      for (let n = data.from; n < data.games; n += data.every) {
        const begun = JSON.parse(lab.start_game(JSON.stringify({ ...g, seed: data.seed + n, first: n % g.seats.length })))
        if (begun.error) throw new Error(begun.error)
        // Once in a while a board grows so big that a game would take all day. It is called off.
        const end = Date.now() + 120_000 * g.seats.length
        for (;;) {
          const r = JSON.parse(lab.step_game(10))
          if (r.error) throw new Error(r.error)
          const over = r.done || Date.now() > end
          say({ k: n, [over ? 'out' : 'now']: r })
          if (over) break
        }
      }
    }
    say({ done: true })
  } catch (e) {
    say({ failed: String((e as Error)?.message ?? e) })
  }
}
