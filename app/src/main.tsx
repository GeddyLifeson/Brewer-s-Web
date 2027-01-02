import '@fontsource-variable/commissioner/wght.css'
import '@fontsource/righteous/latin-400.css'
import './style.css'
import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { wake } from './account'
import { keepFresh } from './Install'
import { Frame } from './Frame'
import { band, liven, sound } from './feel'
import { program } from './program'
import { DeckView } from './DeckView'
import { start, useStatus } from './engine'
import { Home, Loading } from './Home'
import { Toast, toast } from './pieces'
import { aim, fromLink, load, openDeck, store, useStore, visit } from './store'

function App() {
  const { ready } = useStatus()
  const { now, loaded, light } = useStore()
  useEffect(() => {
    document.documentElement.dataset.light = light
  }, [light])
  useEffect(() => {
    if (!ready) return
    const shared = () =>
      fromLink(location.hash).then(d => {
        if (!d) return
        history.replaceState(null, '', location.pathname)
        visit(d)
      }, () => toast('That link is damaged, so the deck could not be read'))
    void load().then(() => (void shared(), void wake(toast)), () => toast('Your decks could not be read from this device'))
    addEventListener('hashchange', shared)
    void navigator.storage?.persist?.()
    if (!program) keepFresh()
    program?.onUpdate(() => toast('A new version is ready', ['Restart now', () => program!.restart()]))
    return () => removeEventListener('hashchange', shared)
  }, [ready])
  // The website's own header and pictures step aside while a deck is open.
  useEffect(() => {
    if (!loaded) return
    const root = document.documentElement
    const at = program ? 'program' : now ? 'deck' : 'home'
    const moved = root.dataset.at !== at
    root.dataset.at = at
    if (moved) scrollTo(0, 0)
    if (at === 'home' && aim.decks) document.getElementById('decks')?.scrollIntoView()
    aim.decks = false
    // A press on Start a deck while the cards were still loading.
    if (at === 'home' && location.hash === '#start') document.getElementById('start')?.scrollIntoView()
  }, [loaded, now])
  // The browser's Back button leaves a deck the way it leaves a page.
  const came = useRef(false)
  useEffect(() => {
    if (!loaded || program) return
    const was = history.state?.deck, id = now?.id
    if (id && id !== was) came.current && !was ? history.pushState({ deck: id }, '', location.pathname) : history.replaceState({ deck: id }, '')
    if (!id && was) history.pushState(null, '', location.pathname)
    // A deck that came by link is still on its way, and takes the place of this page.
    came.current ||= !!id || !location.hash.startsWith('#d=')
  }, [loaded, now?.id])
  useEffect(() => {
    if (program) return
    const moved = () => {
      const id = history.state?.deck
      if (store.loaded && id !== store.now?.id) openDeck(store.decks.find(d => d.id === id) ?? null)
    }
    addEventListener('popstate', moved)
    return () => removeEventListener('popstate', moved)
  }, [])
  // The curtain: a fanfare when the program opens, a chord when a deck does.
  const began = useRef(false)
  useEffect(() => {
    if (!ready || !loaded) return
    setTimeout(() => void band(), 1500)
    if (!began.current) return void ((began.current = true), program && sound('start'))
    if (now) sound('ready')
  }, [ready, loaded, now?.id])
  const screen = !ready || !loaded ? <Loading /> : <>{now ? <DeckView key={now.id} deck={now} /> : <Home />}<Toast /></>
  return program ? <Frame>{screen}</Frame> : screen
}

if ('serviceWorker' in navigator && !import.meta.env.DEV) void navigator.serviceWorker.register('./sw.js')
start()
liven()
createRoot(document.getElementById('root')!).render(<App />)
