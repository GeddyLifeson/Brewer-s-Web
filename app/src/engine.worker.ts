// The small engine and the card data live here, off the screen's thread.
import init, { Engine } from './wasm/brewers_core.js'
import wasm from './wasm/brewers_core_bg.wasm?url'
import type { Manifest } from './types'

let engine: Engine
let manifest: Manifest
let base = ''
let steps: Promise<Blob> | undefined

const say = (m: unknown) => postMessage(m)
const url = (kind: string) => base + 'data/' + manifest.files[kind].file

async function bytes(kind: string, done: (n: number) => void) {
  const r = await fetch(url(kind))
  if (!r.ok || !r.body) throw new Error(`The ${kind} file did not load (${r.status})`)
  const parts: Uint8Array[] = []
  let size = 0
  for (const reader = r.body.getReader(); ; ) {
    const { done: end, value } = await reader.read()
    if (end) break
    parts.push(value)
    size += value.length
    done(size / manifest.files[kind].bytes)
  }
  const all = new Uint8Array(size)
  let at = 0
  for (const p of parts) {
    all.set(p, at)
    at += p.length
  }
  return all
}

async function start(at: string) {
  base = at
  const [, m] = await Promise.all([init({ module_or_path: wasm }), fetch(base + 'data/manifest.json').then(r => r.json())])
  manifest = m
  const got = { cards: 0, tags: 0 }
  const show = (k: 'cards' | 'tags') => (n: number) => {
    got[k] = n
    say({ loading: got.cards * 0.87 + got.tags * 0.13 })
  }
  const [cards, tags] = await Promise.all([bytes('cards', show('cards')), bytes('tags', show('tags'))])
  engine = new Engine(cards, tags)
  say({ ready: manifest })
  engine.load_combos(await bytes('combos', () => {}))
  say({ combos: true, urls: performance.getEntriesByType('resource').map(e => e.name) })
}

/** One combo's words: [mana, mana note, steps, before you start, notes]. */
async function comboText(i: number): Promise<string[]> {
  const f = manifest.files['combo-text']
  steps ??= fetch(url('combo-text')).then(r => r.blob())
  const blob = await steps.catch(e => ((steps = undefined), Promise.reject(e)))
  const k = Math.floor(i / f.rows!)
  const open = blob.slice(f.at![k], f.at![k + 1]).stream().pipeThrough(new DecompressionStream('gzip'))
  return (await new Response(open).json())[i % f.rows!]
}

onmessage = async ({ data }) => {
  if (data.start) return start(data.start).catch(e => say({ failed: String(e.message ?? e) }))
  try {
    let out
    if (data.q === 'combo-text') out = await comboText(data.ask)
    else if (data.q === 'precons') out = await fetch(url('precons')).then(r => r.json())
    else out = JSON.parse(engine.call(data.q, JSON.stringify(data.ask)))
    if (out?.error) throw new Error(out.error)
    say({ n: data.n, out })
  } catch (e) {
    say({ n: data.n, error: String((e as Error).message ?? e) })
  }
}
