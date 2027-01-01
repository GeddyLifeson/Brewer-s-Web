import '@fontsource-variable/commissioner/wght.css'
import '@fontsource/grenze/latin-500.css'
import '@fontsource/grenze/latin-600.css'
import './style.css'
import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { keepFresh } from './Install'
import { DeckView } from './DeckView'
import { start, useStatus } from './engine'
import { Home, Loading } from './Home'
import { Toast, toast } from './pieces'
import { fromLink, load, useStore, visit } from './store'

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
    void load().then(shared, () => toast('Your decks could not be read from this device'))
    addEventListener('hashchange', shared)
    void navigator.storage?.persist?.()
    keepFresh()
    return () => removeEventListener('hashchange', shared)
  }, [ready])
  if (!ready || !loaded) return <Loading />
  return <>{now ? <DeckView key={now.id} deck={now} /> : <Home />}<Toast /></>
}

if ('serviceWorker' in navigator && !import.meta.env.DEV) void navigator.serviceWorker.register('./sw.js')
start()
createRoot(document.getElementById('root')!).render(<App />)
