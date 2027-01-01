import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Card, Manifest } from './types'

const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })
const waiting = new Map<number, [(v: any) => void, (e: Error) => void]>()
let n = 0

export const status = { loading: 0, ready: false, combos: false, failed: '', manifest: null as Manifest | null, turn: 0 }
const listeners = new Set<() => void>()
const tell = () => {
  status.turn++
  listeners.forEach(l => l())
}
const listen = (l: () => void) => (listeners.add(l), () => void listeners.delete(l))
export const useStatus = () => (useSyncExternalStore(listen, () => status.turn), status)

worker.onmessage = ({ data }) => {
  if (data.n !== undefined) {
    const [yes, no] = waiting.get(data.n)!
    waiting.delete(data.n)
    data.error ? no(new Error(data.error)) : yes(data.out)
    return
  }
  if (data.loading) status.loading = data.loading
  if (data.failed) status.failed = data.failed
  if (data.ready) {
    status.ready = true
    status.manifest = data.ready
  }
  if (data.combos) {
    status.combos = true
    keepOffline(data.urls)
  }
  tell()
}
worker.onerror = e => {
  status.failed = e.message || 'The engine stopped'
  tell()
}

export function start() {
  worker.postMessage({ start: new URL('./', location.href).href })
}

export function ask<T>(q: string, ask: unknown = null): Promise<T> {
  return new Promise((yes, no) => {
    waiting.set(++n, [yes, no])
    worker.postMessage({ n, q, ask })
  })
}

/** The first visit loads before the offline helper is in charge, so what was loaded is saved here. */
async function keepOffline(urls: string[]) {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return
  const here = new URL('./', location.href)
  const all = [here.href, ...performance.getEntriesByType('resource').map(e => e.name), ...urls, new URL('data/' + status.manifest!.files.precons.file, here).href, new URL('data/' + status.manifest!.files['combo-text'].file, here).href]
  for (const u of new Set(all)) {
    if (!u.startsWith(here.origin) || u.includes('sw.js')) continue
    const store = await caches.open(u.includes('/data/') || u.includes('/lab/') ? 'data' : 'app')
    if (!(await store.match(u))) await store.add(u).catch(() => {})
  }
  // Yesterday's data goes once today's is complete.
  const live = new Set(Object.values(status.manifest!.files).map(f => f.file))
  const data = await caches.open('data')
  for (const r of await data.keys()) {
    const name = r.url.split('/').pop()!
    if (r.url.includes('/data/') && name !== 'manifest.json' && !live.has(name)) await data.delete(r)
  }
  status.turn++
  localStorage.setItem('offline', '1')
  listeners.forEach(l => l())
}

// ---- cards, fetched once and kept ----
const cards = new Map<number, Card>()
const asked = new Set<number>()
let batch: number[] = []

export const card = (i: number) => cards.get(i)

export async function need(list: number[]) {
  const missing = [...new Set(list)].filter(i => !cards.has(i))
  if (missing.length) for (const c of await ask<Card[]>('cards', missing)) cards.set(c.i, c)
  return list.map(i => cards.get(i)!)
}

/** The card, or nothing until it arrives. */
export function useCard(i: number): Card | undefined {
  useSyncExternalStore(listen, () => cards.has(i))
  if (i >= 0 && !cards.has(i) && !asked.has(i)) {
    asked.add(i)
    batch.push(i)
    if (batch.length === 1)
      queueMicrotask(() => {
        const now = batch
        batch = []
        need(now).then(tell)
      })
  }
  return cards.get(i)
}

/** Asks again when `key` changes, and keeps the last answer on screen meanwhile. */
export function useAsk<T>(q: string, what: unknown, key: string = JSON.stringify(what), on = true): { out?: T; error?: string; busy: boolean } {
  const [state, set] = useState<{ out?: T; error?: string; key?: string }>({})
  const combos = useStatus().combos
  const full = key + combos
  useEffect(() => {
    if (!on) return
    let live = true
    ask<T>(q, what).then(
      out => live && set({ out, key: full }),
      e => live && set({ error: e.message, key: full }),
    )
    return () => void (live = false)
  }, [q, full, on])
  return { ...state, busy: on && state.key !== full }
}

export function picture(c: Card, size: 'small' | 'readable', back = false) {
  const t = status.manifest!.pictures[size]
  return t.replace('{side}', back ? 'back' : 'front').replace('{a}', c.pic[0]).replace('{b}', c.pic[1]).replace('{id}', c.pic).replace('{stamp}', String(c.it))
}
