import { SETUP } from './program'
import { useEffect, useReducer } from 'react'
import { useStatus } from './engine'
import type { Manifest } from './types'

declare const __LAB__: string
type Ask = Event & { prompt: () => Promise<{ outcome: string }> }

// The website is the app. Installing gives it its own icon and window; downloading puts
// everything it can ever ask for on the device.
const inApp = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const agent = navigator.userAgent
const iphone = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)
const macSafari = !iphone && /Macintosh/.test(agent) && /Safari/.test(agent) && !/Chrome|Firefox/.test(agent)

let ask: Ask | null = null
/** How much of the download is in, or null when none is running. */
let share: number | null = null
let wrong = ''
const watching = new Set<() => void>()
const tell = () => watching.forEach(f => f())
addEventListener('beforeinstallprompt', e => (e.preventDefault(), (ask = e as Ask), tell()))
addEventListener('appinstalled', () => ((ask = null), tell()))

const windows = /Windows/.test(navigator.userAgent)
export const saved = () => localStorage.getItem('full') !== null

async function download(m: Manifest, quiet = false) {
  if (share !== null) return
  share = 0
  wrong = ''
  if (!quiet) tell()
  try {
    const app: string[] = await fetch('./files.json').then(r => (r.ok ? r.json() : []))
    const table: [string, number][] = await fetch('./play/files.json').then(r => (r.ok ? r.json() : []))
    const lab = ['brewers_lab.js', 'brewers_lab.wasm.gz'].map(f => `lab/${f}?v=${__LAB__}`)
    const list = [
      ...[...app, './', 'app.webmanifest', 'icon-180.png', 'icon.svg'].map(f => ['app', f]),
      ...[...Object.values(m.files).map(f => 'data/' + f.file), 'data/manifest.json', ...lab, ...table.flatMap(([f]) => (f ? 'play/' + f : []))].map(f => ['data', f]),
      ['app', 'play/'],
    ]
    // What a byte count cannot be read for is small enough not to matter.
    const total = Object.values(m.files).reduce((n, f) => n + f.bytes, 0) + table.reduce((n, [, size]) => n + size, 20_100_000)
    let got = 0
    for (const [name, f] of list) {
      const url = new URL(f, location.href.split('#')[0]).href
      const box = await caches.open(name)
      const old = await box.match(url)
      if (old) {
        got += (await old.blob()).size
      } else {
        const r = await fetch(url)
        if (!r.ok || !r.body) throw new Error('A file did not arrive')
        const parts: BlobPart[] = []
        for (const reader = r.body.getReader(); ; ) {
          const { done, value } = await reader.read()
          if (done) break
          parts.push(value as BlobPart)
          got += value.length
          share = Math.min(0.99, got / total)
          if (!quiet) tell()
        }
        await box.put(url, new Response(new Blob(parts), { headers: { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream' } }))
      }
      share = Math.min(0.99, got / total)
      if (!quiet) tell()
    }
    localStorage.setItem('full', m.built)
  } catch {
    wrong = navigator.onLine ? 'The download stopped. What arrived is kept, so trying again carries on from there.' : 'No internet right now. Try again when you are back online.'
  }
  share = null
  tell()
}

let manifest: Manifest | null = null
/** Somebody who downloaded everything keeps having everything when cards or the app change. */
export const keepFresh = () => void setTimeout(() => saved() && navigator.onLine && manifest && localStorage.getItem('full') !== manifest.built && download(manifest, true), 8000)

export function GetApp() {
  const [, again] = useReducer((n: number) => n + 1, 0)
  const m = useStatus().manifest
  manifest = m
  useEffect(() => {
    watching.add(again)
    return () => void watching.delete(again)
  }, [])
  // On Apple devices the installed app has a cupboard of its own, so download inside it, not here.
  const elsewhere = !inApp && (iphone || macSafari)
  return (
    <div className="get-app">
      {windows && !inApp && (
        <>
          <a className="button main" href={SETUP}>Download for Windows</a>
          <p>A normal Windows program with its own window and icon. Everything works without internet, and it updates itself. About 160 MB. Windows may say it does not know the program yet: choose More info, then Run anyway.</p>
          <p>Decks made here do not move by themselves. Bring one over with its link from Share, and open it in the program with “A list”.</p>
        </>
      )}
      {windows && !inApp ? null : elsewhere ? (
        <>
          <p>Use it here in the browser, or install it to have it without internet:</p>
          <ol>
            {iphone ? <><li>Tap Share in Safari, then Add to Home Screen.</li><li>Open Lotusweft from its new icon.</li></> : <><li>In Safari’s File menu, choose Add to Dock.</li><li>Open Lotusweft from the Dock.</li></>}
            <li>Tap Download for offline use there.</li>
          </ol>
          <p>The installed app keeps its own decks. To bring one over, copy its link from Share and open it in the app with “A list”.</p>
        </>
      ) : (
        <>
          {!inApp && ask && <button className="main" onClick={async () => ((await ask!.prompt()).outcome === 'accepted' && ((ask = null), m && void download(m)), again())}>Install the app</button>}
          {share !== null ? (
            <><progress max={1} value={share} aria-label="Downloading" /><p>Downloading, {Math.round(share * 100)}%. You can keep building.</p></>
          ) : saved() ? (
            <p>Everything is on this device: the app, every card’s words, every combo, the lab and the game table. Pictures are kept once you have seen them.</p>
          ) : (
            <><button className={inApp || !ask ? 'main' : ''} disabled={!m} onClick={() => m && void download(m)}>Download for offline use</button><p>About 130 MB. Cards, combos, the lab and the game table then work without internet. Card pictures are kept once you have seen them.</p></>
          )}
          {!inApp && !ask && !saved() && <p>To get an icon and a window of its own, look for Install in your browser’s menu or address bar.</p>}
        </>
      )}
      {wrong && <p className="warn">{wrong}</p>}
    </div>
  )
}
