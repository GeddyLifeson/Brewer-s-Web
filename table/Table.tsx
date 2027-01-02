import { HERE } from './shim'
import '../src/polyfills/cryptoRandomUUID'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/jetbrains-mono'
import 'mana-font/css/mana.css'
import '../src/index.css'
import '../src/i18n'
import './commissioner.css'
import './table.css'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { installHiddenDocumentMotion } from '../src/animation/hiddenDocumentMotion'
import { CardFoilClockProvider } from '../src/components/animation/cardVfx/CardFoilOverlay'
import { AppToast } from '../src/components/chrome/AppToast'
import { ErrorBoundary } from '../src/components/ErrorBoundary'
import { EngineLostModal } from '../src/components/modal/EngineLostModal'
import { NonFatalPanicToast } from '../src/components/modal/NonFatalPanicToast'
import { StuckDecisionToast } from '../src/components/modal/StuckDecisionToast'
import { ACTIVE_DECK_KEY, STORAGE_KEY_PREFIX } from '../src/constants/storage'
import { launchAiGame } from '../src/services/aiGameLaunch'
import { ensurePreload } from '../src/startup/preloadAssets'
import { initializeConnectivity } from '../src/stores/connectivityStore'
import i18n from 'i18next'
import { useGameStore } from '../src/stores/gameStore'
import { useUiStore } from '../src/stores/uiStore'
import { FORMAT_DEFAULTS } from '../src/stores/multiplayerStore'
import { usePreferencesStore } from '../src/stores/preferencesStore'
import { prepare } from './cards'

const GamePage = lazy(() => import('../src/pages/GamePage').then(m => ({ default: m.GamePage })))

/** What the deck builder leaves behind before it opens this page. The first seat is the person. */
export type Seat = { name: string; commander: string[]; main: [string, number][]; level?: string }
type Order = { id: string; seats: Seat[]; begun?: boolean }
const read = (): Order | null => {
  try { return JSON.parse(localStorage.getItem('table') ?? 'null') } catch { return null }
}
const leave = () => location.replace('../')

function Wait({ say }: { say: string }) {
  return (
    <div className="lw-wait" role="status">
      <svg viewBox="-60 -44 120 88" aria-hidden="true"><g className="lw-petals"><path d="M0 26C-16 8-14-14 0-34 14-14 16 8 0 26Z" fill="#ff7a38" /><path d="M-4 26C-24 18-32 0-30-20-12-12-2 6-4 26Z" fill="#ffc23d" /><path d="M4 26C24 18 32 0 30-20 12-12 2 6 4 26Z" fill="#ffc23d" /><path d="M-6 27C-28 28-44 18-52 2-32-2-14 8-6 27Z" fill="#3cc0b2" /><path d="M6 27C28 28 44 18 52 2 32-2 14 8 6 27Z" fill="#3cc0b2" /></g><ellipse className="lw-orbit" rx="56" ry="15" cy="12" fill="none" stroke="#fff3d9" strokeWidth="2.5" pathLength="100" /></svg>
      <p>{say}</p>
    </div>
  )
}

function Start() {
  const go = useNavigate()
  const [wrong, setWrong] = useState('')
  const once = useRef(false)
  useEffect(() => {
    if (once.current) return
    once.current = true
    const order = read()
    // Arriving here a second time means the game was left.
    if (!order || order.begun) return leave()
    void (async () => {
      const ready = await prepare(order.seats)
      for (const k of Object.keys(localStorage)) if (k.startsWith(STORAGE_KEY_PREFIX)) localStorage.removeItem(k)
      const names = order.seats.map((s, k) => (order.seats.findIndex(x => x.name === s.name) === k ? s.name : `${s.name} ${k + 1}`))
      order.seats.forEach((_, k) => localStorage.setItem(STORAGE_KEY_PREFIX + names[k], JSON.stringify({
        format: 'Commander', sideboard: [], ...ready[k],
      })))
      localStorage.setItem(ACTIVE_DECK_KEY, names[0])
      localStorage.setItem('table', JSON.stringify({ ...order, begun: true }))
      const ai = order.seats.slice(1).map((s, k) => ({ difficulty: s.level ?? 'Medium', deckId: `saved:${names[k + 1]}` }))
      const players = order.seats.length
      const formatConfig = { ...FORMAT_DEFAULTS.Commander }
      launchAiGame(((to: string, options: object) => void go(to, { ...options, replace: true })) as typeof go, {
        formatConfig, resume: { difficulty: ai[0].difficulty, aiSeats: ai }, query: `difficulty=${ai[0].difficulty}&format=Commander&players=${players}&match=bo1`,
      })
    })().catch(e => setWrong(String((e as Error)?.message ?? e)))
  }, [go])
  if (wrong) return <div className="lw-wait"><p>The table could not be set: {wrong}</p><button onClick={leave}>Back to the deck</button></div>
  return <Wait say="Shuffling up" />
}
/** Once, in the first game: how a card gets played. */
function Tip() {
  const [on, setOn] = useState(() => localStorage.getItem('table-tip') !== 'seen')
  const mine = useGameStore(s => s.gameState?.waiting_for?.type === 'Priority')
  if (!on || !mine) return null
  const touch = matchMedia('(pointer: coarse)').matches
  return (
    <div className="lw-tip" role="status">
      <p>{touch ? 'To play a card, tap your hand, then tap the card.' : 'To play a card, drag it up onto the table, or double-click it.'} Cards you can play have a bright edge.</p>
      <button onClick={() => (localStorage.setItem('table-tip', 'seen'), setOn(false))}>Got it</button>
    </div>
  )
}
/** Remembers the game, so the deck builder can offer the way back to one that was left. */
function Keep() {
  const over = useGameStore(s => s.gameState?.waiting_for?.type === 'GameOver')
  // While creatures are being picked, a tap on a card's small signs picks the card.
  const picking = useUiStore(s => s.combatMode !== null)
  useEffect(() => void document.body.toggleAttribute('data-picking', picking), [picking])
  useEffect(() => localStorage.setItem('table-game', location.hash), [])
  useEffect(() => void (over && localStorage.removeItem('table-game')), [over])
  return null
}
const touch = matchMedia('(pointer: coarse)').matches
const say = (detail: string) => dispatchEvent(new CustomEvent('lw-say', { detail }))
/** One line about what just happened, for the things the table would otherwise do in silence. */
function Say() {
  const [text, set] = useState('')
  useEffect(() => {
    let k = 0
    const on = (e: Event) => (set((e as CustomEvent<string>).detail), clearTimeout(k), (k = window.setTimeout(() => set(''), 3600)))
    addEventListener('lw-say', on)
    // A button that is only a picture says what it just did, since a finger cannot hover over it.
    const name = (e: MouseEvent) => {
      const b = (e.target as Element).closest?.('button.phone-hit')
      if (touch && b && !b.textContent?.replace(b.querySelector('[role=tooltip]')?.textContent ?? '', '').trim()) setTimeout(() => b.isConnected && b.getAttribute('aria-label') && say(b.getAttribute('aria-label')!), 80)
    }
    addEventListener('click', name)
    return () => (removeEventListener('lw-say', on), removeEventListener('click', name), clearTimeout(k))
  }, [])
  return <div className="lw-say" role="status">{text && <p>{text}</p>}</div>
}
/** Out of a full table: no need to sit through the rest. */
function Out() {
  const out = useGameStore(s => s.gameState?.waiting_for?.type !== 'GameOver' && !!(s.gameState?.players.find(p => p.id === 0) as { is_eliminated?: boolean } | undefined)?.is_eliminated)
  const [watch, setWatch] = useState(false)
  if (!out || watch) return null
  return (
    <div className="lw-tip" role="status">
      <p>You are out of this game. The others play on.</p>
      <div className="lw-two"><button onClick={() => (localStorage.removeItem('table-game'), leave())}>Back to the deck</button><button onClick={() => setWatch(true)}>Keep watching</button></div>
    </div>
  )
}
function Leave() {
  const { state } = useLocation()
  useEffect(() => {
    // The deck builder says why a game could not start.
    if (state?.setupError) localStorage.setItem('table-said', String(state.setupError).replace(/^Deck validation failed: |Player deck: /g, ''))
    leave()
  }, [state])
  return <Wait say="Back to your deck" />
}

/** phase writes for a mouse. On a touch screen the same lines say tap. */
function touchWords() {
  const turn = (v: any): any => typeof v === 'string'
    ? v.replace(/double-click or drag to play/g, 'tap Cast, or drag it up').replace(/^\(shift-click[^)]*\)$/, '').replace(/[Rr]ight-click/g, m => (m[0] === 'R' ? 'Hold' : 'hold')).replace(/\bClick/g, 'Tap').replace(/\bclick/g, 'tap').replace(/([Tt])aping/g, '$1apping')
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, turn(x)])) : v
  for (const ns of ['game', 'common']) i18n.addResourceBundle('en', ns, turn(i18n.getResourceBundle('en', ns)), true, true)
}
async function begin() {
  if (matchMedia('(pointer: coarse)').matches) touchWords()
  installHiddenDocumentMotion()
  await initializeConnectivity()
  // First visit: our own manners. Anything changed in the table's settings afterwards is kept.
  const prefs = usePreferencesStore
  if (localStorage.getItem('table-set') !== '1') {
    prefs.setState({ boardBackground: 'custom', customBackgroundUrl: new URL('board.svg', HERE).href, logPanelLastChoice: 'closed', battlefieldCardDisplay: 'full_card', musicMuted: true, musicVolume: 0, sfxVolume: 55, nativeEngineEnabled: false, telemetryEnabled: false, showFoilEffects: false, showCardPreviewFooter: false } as never)
    localStorage.setItem('table-set', '1')
  }
  // Cards were hard to read on a computer. Big once; a size picked later stays.
  if (localStorage.getItem('table-big') !== '1') {
    if (matchMedia('(min-width: 1000px) and (min-height: 700px)').matches && prefs.getState().cardSize === 'medium') prefs.setState({ cardSize: 'large' })
    localStorage.setItem('table-big', '1')
  }
  prefs.setState({ sfxMuted: localStorage.getItem('sound') === 'off', telemetryEnabled: false, nativeEngineEnabled: false, dismissedSandboxToolsNudge: true, dismissedFlowHelpNudge: matchMedia("(max-width: 640px)").matches, dismissedReportCardNudge: true } as never)
  void ensurePreload()
  createRoot(document.getElementById('root')!).render(
    <HashRouter>
      <div className="min-h-screen text-white">
        <ErrorBoundary>
          <Suspense fallback={<Wait say="Setting the table" />}>
            <CardFoilClockProvider>
              <Routes>
                <Route path="/" element={<Start />} />
                <Route path="/game/:id" element={<><GamePage /><Tip /><Keep /><Say /><Out /></>} />
                <Route path="*" element={<Leave />} />
              </Routes>
            </CardFoilClockProvider>
          </Suspense>
          <AppToast /><EngineLostModal /><NonFatalPanicToast /><StuckDecisionToast />
        </ErrorBoundary>
      </div>
    </HashRouter>,
  )
}
void begin()
