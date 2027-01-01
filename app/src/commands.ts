import { ask } from './engine'
import { toast } from './pieces'
import { program, SITE } from './program'
import { blank, canRedo, canUndo, fromFile, openDeck, redo, store, toFile, undo } from './store'
import type { Import } from './Home'

// Everything the program's menus can do. Screens listen for the parts that are theirs.
type Listener = (what: string) => void
const listeners = new Map<string, Set<Listener>>()
export function on(who: string, f: Listener) {
  const all = listeners.get(who) ?? new Set()
  listeners.set(who, all.add(f))
  return () => void all.delete(f)
}
const tell = (who: string, what: string) => listeners.get(who)?.forEach(f => f(what))
/** The start screen has to be there before it can open one of its sheets. */
const home = (what: string) => {
  openDeck(null)
  setTimeout(() => tell('home', what), 60)
}

export async function read(name: string, text: string) {
  try {
    const d = await fromFile(text)
    if (d) return openDeck(d)
    const r = await ask<Import>('import', text)
    if (!r.cards.length && !r.commanders.length) return toast(`${name} has no cards in it`)
    openDeck({ ...blank(), name: name.replace(/\.\w+$/, ''), commanders: r.commanders, cards: r.cards, maybe: r.maybe.map(m => m[0]) })
    if (r.problems.length) toast(`${r.problems.length} line${r.problems.length > 1 ? 's were' : ' was'} not understood and left out`)
  } catch {
    toast(`${name} could not be read`)
  }
}

export type Command = { id: string; name: string; keys?: string; when?: () => boolean; go: () => unknown }
const deck = () => !!store.now
const tab = (id: string, name: string, keys?: string): Command => ({ id, name, keys, when: deck, go: () => tell('deck', id) })
export const MENUS: [string, (Command | null)[]][] = [
  ['File', [
    { id: 'new', name: 'New deck', keys: 'Ctrl+N', go: () => home('commander') },
    { id: 'open', name: 'Open a deck file', keys: 'Ctrl+O', go: () => program!.openFile().then(f => f && read(f.name, f.text)) },
    { id: 'paste', name: 'Paste a list', go: () => home('paste') },
    null,
    { id: 'save', name: 'Save a copy', keys: 'Ctrl+S', when: deck, go: async () => {
      const d = store.now!
      if (await program!.saveFile((d.name || 'Deck') + '.lotusdeck', await toFile(d))) toast('Saved. Your deck also saves itself as you work.')
    } },
    { id: 'text', name: 'Save as text', keys: 'Ctrl+Shift+S', when: deck, go: async () => {
      const { asText } = await import('./Share')
      if (await program!.saveFile((store.now!.name || 'Deck') + '.txt', await asText(store.now!))) toast('Saved as text')
    } },
    tab('share', 'Share and versions'),
    null,
    { id: 'close', name: 'Back to your decks', keys: 'Ctrl+W', when: deck, go: () => openDeck(null) },
    { id: 'settings', name: 'Settings', keys: 'Ctrl+,', go: () => home('settings') },
    { id: 'quit', name: 'Exit', keys: 'Alt+F4', go: () => program!.quit() },
  ]],
  ['Edit', [
    { id: 'undo', name: 'Undo', keys: 'Ctrl+Z', when: canUndo, go: undo },
    { id: 'redo', name: 'Redo', keys: 'Ctrl+Y', when: canRedo, go: redo },
    null,
    tab('find', 'Add a card', 'Ctrl+F'),
    tab('search', 'Search every card', '/'),
  ]],
  ['View', [
    tab('web', 'Web', 'Ctrl+1'), tab('combos', 'Combos', 'Ctrl+2'), tab('numbers', 'Numbers', 'Ctrl+3'), tab('hands', 'Hands', 'Ctrl+4'), tab('play', 'Play', 'Ctrl+5'), tab('lab', 'Lab', 'Ctrl+6'),
    null,
    tab('ideas', 'Ideas'), tab('cuts', 'Cuts'),
    null,
    { id: 'bigger', name: 'Bigger', keys: 'Ctrl++', go: () => program!.zoom(1) },
    { id: 'smaller', name: 'Smaller', keys: 'Ctrl+-', go: () => program!.zoom(-1) },
    { id: 'normal', name: 'Normal size', keys: 'Ctrl+0', go: () => program!.zoom(0) },
    { id: 'full', name: 'Full screen', keys: 'F11', go: () => program!.fullScreen() },
  ]],
  ['Help', [
    { id: 'keys', name: 'Keyboard shortcuts', keys: 'F1', go: () => tell('frame', 'keys') },
    { id: 'site', name: 'Guides on lotusweft.com', go: () => program!.outside(SITE + 'precons') },
    { id: 'update', name: 'Check for updates', go: async () => toast(await program!.checkUpdate()) },
    null,
    { id: 'about', name: 'About Lotusweft', go: () => tell('frame', 'about') },
  ]],
]
const all = MENUS.flatMap(m => m[1]).filter((c): c is Command => !!c)
export const run = (id: string) => {
  const c = all.find(c => c.id === id)
  if (c && (c.when?.() ?? true)) void c.go()
}

const own = new Set(['/', 'Alt+F4', 'Ctrl+Z', 'Ctrl+Y']) // handled where they belong
export function keyboard(e: KeyboardEvent) {
  const key = (e.ctrlKey ? 'Ctrl+' : '') + (e.shiftKey && e.key.length === 1 && /[a-z]/i.test(e.key) ? 'Shift+' : '') + (e.key === '=' ? '+' : e.key.length === 1 ? e.key.toUpperCase() : e.key)
  const c = all.find(c => c.keys === key)
  if (!c || own.has(key) || document.querySelector('dialog')) return
  e.preventDefault()
  e.stopPropagation()
  run(c.id)
}
