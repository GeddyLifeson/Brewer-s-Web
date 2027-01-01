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
import { fromLink, load, useStore, visit } from './store'

function App() {
  const { ready } = useStatus()
  const { now, loaded, light, decks } = useStore()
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
    if (root.dataset.at !== at) scrollTo(0, 0)
    root.dataset.at = at
    root.toggleAttribute('data-known', decks.length > 0)
    decks.length ? localStorage.setItem('decks', '1') : localStorage.removeItem('decks')
  }, [loaded, now, decks.length])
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
