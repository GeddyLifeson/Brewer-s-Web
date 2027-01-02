// phase's own build settings, minus what only its website needs, plus our entry page.
import path from 'node:path'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import type { Plugin } from 'vite'
process.env.DATA_BASE_URL = '/__table'
process.env.CARD_DATA_URL = '/__table/card-data.json'
process.env.ENGINE_WASM_URL = '/__table/engine.wasm'
const { default: theirs } = await import('../vite.config')
const out = process.env.TABLE_OUT!
const stamp = createHash('sha256').update(readFileSync(path.join(out, 'engine.wasm.gz'))).update(readFileSync(path.join(out, 'cards.bin'))).update(readFileSync(path.join(out, 'pictures.bin'))).digest('hex').slice(0, 10)
const cards = createHash('sha256').update(readFileSync(path.join(out, 'cards.bin'))).digest('hex').slice(0, 10)
// Words that name phase's site or lead to its menus. phase is credited in the menu and in THIRD-PARTY.txt.
const words: Plugin = {
  name: 'lotusweft-words', enforce: 'pre',
  transform: (code, id) => (/locales\/en\/\w+\.json/.test(id) ? { code: code.replaceAll('"Workspace Tool"', '"On the table"').replaceAll('or mulligan again for a fresh 7.', 'or mulligan again: you draw 7 and put some back.').replaceAll('phase.rs hit', 'The table hit').replaceAll('phase.rs lost', 'The table lost').replaceAll('phase.rs has been', 'The table has been').replaceAll('phase.rs is waiting', 'The table is waiting').replaceAll('version of phase.rs', 'version of the table').replaceAll('Phase skips are automatic. Use stops or Full Control when you want paper-style priority windows.', 'Steps where you have nothing to do are skipped for you. To stop at one anyway, pick it in the turn bar.').replaceAll('Learn Flow', 'Show me').replaceAll('(Player — ', '(').replaceAll('"{{name}} is under attack"', '"Under attack: {{name}}"').replace(/"(mainMenu|returnToMenu|backToMenu)": "[^"]*"/g, '"$1": "Back to the deck"'), map: null } : undefined),
}
// A problem seen here is ours to look at first, so reports come to us and not to phase.
const reports: Plugin = {
  name: 'lotusweft-reports', enforce: 'pre',
  transform: (code, id) => (/components\/modal\/\w+\.tsx/.test(id) && code.includes('/issues/new') ? { code: code.replace('${__GIT_REPO_URL__}/issues/new', 'https://github.com/GeddyLifeson/Brewer-s-Web/issues/new'), map: null } : undefined),
}
// Against the computer one press on Concede ended the game at once, beside "Back to the deck" in the same menu. Ask first.
const sure: Plugin = {
  name: 'lotusweft-sure', enforce: 'pre',
  transform(code, id) {
    if (!/components\/chrome\/GameMenu\.tsx/.test(id)) return
    const asked = code.replace(/setOpen\(false\);\s*handleConcede\(\);/, "setOpen(false); if (window.confirm('Concede this game? You lose it, and it cannot be picked up again.')) { localStorage.removeItem('table-game'); handleConcede(); }")
    if (asked === code) this.error('Concede is no longer where the table expects it')
    // Looking at the computer's hand and conjuring cards are phase's own testing tools. Here the game is fair.
    const fair = asked.replace('{showSandboxTools && onSandboxToolsClick && (', '{false && showSandboxTools && onSandboxToolsClick && (').replace('{isAiMode && (\n            <MenuButton\n              label={showAiHand', '{false && isAiMode && (\n            <MenuButton\n              label={showAiHand').replace('{onToggleDebugInteractionMode && (', '{false && onToggleDebugInteractionMode && (').replace('{onToggleDebugClickModeButtonVisible && (', '{false && onToggleDebugClickModeButtonVisible && (')
    if (fair.split('{false && ').length !== 5) this.error('The testing tools are no longer where the table expects them')
    return { code: fair, map: null }
  },
}
// The game log said "Player 1" and "Player 2": use the names the players have on the table.
const named: Plugin = {
  name: 'lotusweft-named', enforce: 'pre',
  transform(code, id) {
    if (!/components\/log\/LogEntry\.tsx|viewmodel\/logSearch\.ts/.test(id)) return
    const told = code.replace(/(data-segment="PlayerName"[\s\S]*?)\{segment\.value\.name\}/, '$1{seatName(segment.value.player_id) ?? segment.value.name}').replace(/(case "PlayerName":\s*return) segment\.value\.name/, '$1 seatName(segment.value.player_id) ?? segment.value.name')
    if (told === code) this.error('Player names are no longer where the log expects them')
    return { code: `import { seatName } from ${JSON.stringify(path.join(import.meta.dirname, 'names.ts'))}\n${told}`, map: null }
  },
}
// Undo kept its last point after the turn had passed, so one press could rewind most of a round. It now reaches back
// within the turn only, and a land can be taken back too. The graveyard says whose it is, and commander damage says what it is.
const clear: Plugin = {
  name: 'lotusweft-clear', enforce: 'pre',
  transform(code, id) {
    const here = JSON.stringify(path.join(import.meta.dirname, 'names.ts'))
    const swaps: [RegExp, string, string, string?][] = [
      [/constants\/game\.ts/, '"ActivateAbility",\n]);', '"ActivateAbility",\n  "PlayLand",\n]);'],
      [/stores\/gameStore\.ts/, '&& checkpoint.scope === store.localPosition?.scope\n', '&& checkpoint.scope === store.localPosition?.scope\n    && ((checkpoint.state as any).state ?? checkpoint.state).turn_number === store.localPosition?.turnNumber\n'],
      [/zone\/ZoneViewer\.tsx/, 'const zoneLabel = t(ZONE_TITLE_KEYS[zone]);', 'const zoneLabel = whose(playerId, t(ZONE_TITLE_KEYS[zone]));', `import { whose } from ${here}\n`],
      [/board\/CommanderDamage\.tsx/, '      {entriesForVictim.map(', '      <span className="text-[9px] font-semibold leading-tight text-slate-200">Commander damage</span>\n      {entriesForVictim.map('],
    ]
    // On a phone: the commander had no button to cast it, Confirm fell off the screen beside Decline, a creature that
    // must attack was only refused afterwards, prompts began mid-sentence, and a refused card did not say so.
    swaps.push(
      [/zone\/CommanderCardZone\.tsx/, '      </CardCarrySurface>\n    </motion.button>\n    </div>\n  );\n  if (!railHome) return card;', '      </CardCarrySurface>\n    </motion.button>\n    {canCast && ownCommander && !interactionDisabled && <button type="button" className="lw-cast" onClick={() => dispatchAction(castAction!)}>Cast</button>}\n    </div>\n  );\n  if (!railHome) return card;'],
      [/cardChoice\/libraryModals\.tsx/, '<div className="flex gap-2 max-lg:', '<div className="flex max-sm:flex-col-reverse gap-2 max-lg:'],
      [/board\/ActionButton\.tsx/, '      setCombatMode("attackers");\n    } else if', '      setCombatMode("attackers");\n      const duty = waitingFor?.type === "DeclareAttackers" ? Object.entries(waitingFor.data.attacker_constraints ?? {}).filter(([id, r]) => (r as any).kind === "MustAttack" && offeredAttackerIds.includes(Number(id))).map(([id]) => Number(id)) : [];\n      if (duty.length > 0) { selectAllAttackers(duty); window.dispatchEvent(new CustomEvent("lw-say", { detail: duty.length === 1 ? "One creature must attack, so it is already chosen." : `${duty.length} creatures must attack, so they are already chosen.` })); }\n    } else if'],
      [/targeting\/TargetingOverlay\.tsx/, '<RichLabel text={overlayPrompt} />', '<RichLabel text={/^[a-z]/.test(String(overlayPrompt)) ? `Choose ${overlayPrompt}` : overlayPrompt} />'],
      [/hooks\/useCardGesture\.ts/, '    setRefusing(true);\n', '    setRefusing(true);\n    window.dispatchEvent(new CustomEvent("lw-say", { detail: "You can’t play that right now: not enough mana, or not the moment for it." }));\n'],
      [/stores\/uiStore\.ts/, '  toggleManualManaOverride: () =>\n    set((s) => ({ manualManaOverride: !s.manualManaOverride })),', '  toggleManualManaOverride: () => {\n    set((s) => ({ manualManaOverride: !s.manualManaOverride }));\n    window.dispatchEvent(new CustomEvent("lw-say", { detail: useUiStore.getState().manualManaOverride ? "You now choose which lands pay." : "Lands pay by themselves again." }));\n  },'],
      [/modal\/PriorZoneChoices\.tsx/, '{chosen.public_name && `${chosen.public_name} · `}\n                <span>{t("priorZoneChoices.object", { id: chosen.id })}</span>', '{chosen.public_name ?? "A hidden card"}'],
    )
    let now = code
    for (const [file, was, next, head = ''] of swaps) {
      if (!file.test(id.split('?')[0])) continue
      if (!now.includes(was)) this.error(`${file} has changed, so the table could not be made clearer there`)
      now = head + now.replace(was, () => next)
    }
    if (now !== code) return { code: now, map: null }
  },
}
// The table has nothing that opens a replay file, so the end of a game does not offer to save one.
const ends: Plugin = {
  name: 'lotusweft-ends', enforce: 'pre',
  transform(code, id) {
    if (!/pages\/GamePage\.tsx/.test(id)) return
    const cut = code.replace('{canSaveReplay && (', '{false && canSaveReplay && (')
    if (cut === code) this.error('Save Replay is no longer where the table expects it')
    return { code: cut, map: null }
  },
}
// Lotusweft keeps the table for offline use itself, so phase's own service worker stays out.
const quiet: Plugin = {
  name: 'lotusweft-no-worker',
  resolveId: id => (id === 'virtual:pwa-register' ? '\0no-worker' : undefined),
  load: id => (id === '\0no-worker' ? 'export const registerSW = () => async () => {}' : undefined),
}
// The style builder looks for class names beside the entry page; they are in phase's folder.
const styles: Plugin = {
  name: 'lotusweft-styles', enforce: 'pre',
  transform: (code, id) => (/src\/index\.css/.test(id) ? { code: code.replace('@import "tailwindcss";', '@import "tailwindcss" source("./");'), map: null } : undefined),
}
// Panels painted in fixed night blues take our petrol instead. Done on the finished style sheet,
// where a class name holding the same number is written with a backslash and so stays as it is.
const PAINT: Record<string, string> = {
  '0b1020': '0f3a46', '171e2a': '154b55', '1b183e': '154b55', '0a0f1b': '0a2f3c', '090d18': '0b333f', '060a16': '0a2a36', '020617': '08242f', '0f172a': '0f3a46', '1a1a2e': '0f3a46', '111827': '0f3a46', '1f2937': '154b55',
  '67e8f9': '7ad7c8', '22d3ee': '56c9ba', '38bdf8': '3cc0b2', '06b6d4': '3cc0b2', '818cf8': '7ad7c8', 'fbbf24': 'ffc23d', 'f59e0b': 'ffc23d', 'fcd34d': 'ffd566', 'fb923c': 'ff7a38', '34d399': 'b6cb5d', '10b981': 'a9bf4f', '94a3b8': 'a3c0b9', 'e2e8f0': 'f3e7cb',
}
const paint: Plugin = {
  name: 'lotusweft-paint', enforce: 'post',
  generateBundle(_, files) {
    for (const f of Object.values(files)) if (f.type === 'asset' && f.fileName.endsWith('.css')) f.source = String(f.source).replace(/(?<!\\)#([0-9a-f]{6})(?=[0-9a-f]{2}\b|[^0-9a-f\w-])/gi, (all, hex) => (PAINT[hex.toLowerCase()] ? '#' + PAINT[hex.toLowerCase()] : all))
  },
}
// Everything the offline download has to fetch, with its size.
const list: Plugin = {
  name: 'lotusweft-list', enforce: 'post',
  closeBundle() {
    const names = ['', 'board.svg', 'engine.wasm.gz', 'cards.bin', 'cards.index', 'pictures.bin', 'pictures.index', 'tokens.index', ...readdirSync(path.join(out, 'sounds')).map(f => 'sounds/' + f), ...readdirSync(path.join(out, 'assets')).filter(f => !f.startsWith('draft_wasm_bg')).map(f => 'assets/' + f)]
    const version = (f: string) => (f.startsWith('cards.') ? '?v=' + cards : /\.(gz|bin|index)$/.test(f) ? '?v=' + stamp : '')
    writeFileSync(path.join(out, 'files.json'), JSON.stringify(names.map(f => [f + version(f), statSync(path.join(out, f || 'index.html')).size])))
  },
}
const shim = path.resolve(import.meta.dirname, 'shim.ts')
const first: Plugin = {
  name: 'lotusweft-shim', enforce: 'pre',
  transform: (code, id) => (/adapter\/engine-worker\.ts/.test(id) ? { code: `import ${JSON.stringify(shim)};\n${code}`, map: null } : undefined),
}
export default async (env: { mode: string; command: 'build' | 'serve' }) => {
  const c: any = await (theirs as any)(env)
  const drop = /pwa|workbox|compress|offline-shell|build-manifest/i
  return {
    ...c, base: './', root: import.meta.dirname, publicDir: false,
    plugins: [first, styles, quiet, words, reports, sure, named, clear, ends, ...c.plugins.flat(9).filter((p: any) => p && !drop.test(p.name ?? '')), paint, list],
    define: { ...c.define, __BUILT__: JSON.stringify(stamp), __CARDS__: JSON.stringify(cards) },
    worker: { format: 'es', plugins: () => [first, ...c.worker.plugins()] },
    build: { target: 'esnext', outDir: path.join(out), emptyOutDir: false, chunkSizeWarningLimit: 9000 },
  }
}
