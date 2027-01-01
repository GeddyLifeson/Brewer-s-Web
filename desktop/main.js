// The Lotusweft program for Windows. It shows the same app as the website, from files
// inside the program, so it needs no internet. When there is internet it quietly fetches
// newer card data for the next start, and newer versions of itself.
const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, net, protocol, screen, shell } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { createHash } = require('node:crypto')

const SITE = require('./package.json').site
const HOME = 'app://lotusweft/'
const inside = process.env.LOTUSWEFT_SITE ?? path.join(app.isPackaged ? process.resourcesPath : __dirname, 'site')
if (process.env.LOTUSWEFT_HOME) app.setPath('userData', process.env.LOTUSWEFT_HOME)
const kept = path.join(app.getPath('userData'), 'card-data')

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, allowServiceWorkers: true, stream: true, codeCache: true } }])

const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return null } }
/** Where card data is read from: the newer of what came with the program and what was fetched since. */
function dataFolder() {
  const mine = read(path.join(inside, 'data', 'manifest.json'))
  const newer = read(path.join(kept, 'manifest.json'))
  return newer && (!mine || Date.parse(newer.built) > Date.parse(mine.built)) ? kept : path.join(inside, 'data')
}

function serve(from) {
  protocol.handle('app', async request => {
    const at = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, '') || 'index.html'
    const data = at.startsWith('data/')
    const root = data ? from : inside
    const file = path.resolve(root, data ? at.slice(5) : at)
    if (!file.startsWith(path.resolve(root) + path.sep)) return new Response('', { status: 404 })
    return net.fetch(pathToFileURL(file).href).catch(() => new Response('', { status: 404 }))
  })
}

/** Fetches today's card data whole, checks it, and only then lets the next start use it. */
async function freshData(from) {
  const get = async f => {
    const r = await net.fetch(SITE + 'data/' + f, { cache: 'no-store' })
    if (!r.ok) throw Error(f + ' ' + r.status)
    return Buffer.from(await r.arrayBuffer())
  }
  const text = await get('manifest.json')
  const next = JSON.parse(text)
  const now = read(path.join(from, 'manifest.json'))
  if (!(Date.parse(next.built) > Date.parse(now.built)) || next.format !== now.format) return
  fs.mkdirSync(kept, { recursive: true })
  const names = Object.values(next.files).map(f => f.file)
  for (const name of names) {
    if (path.basename(name) !== name) throw Error('odd name')
    const to = path.join(kept, name)
    if (fs.existsSync(to)) continue
    const body = await get(name)
    const mark = /-([0-9a-f]{12})\.\w+$/.exec(name)
    if (!mark || !createHash('sha256').update(body).digest('hex').startsWith(mark[1])) throw Error(name + ' is damaged')
    fs.writeFileSync(to + '.part', body)
    fs.renameSync(to + '.part', to)
  }
  const before = new Set(Object.values(now.files).map(f => f.file))
  fs.writeFileSync(path.join(kept, 'manifest.part'), text)
  fs.renameSync(path.join(kept, 'manifest.part'), path.join(kept, 'manifest.json'))
  for (const f of fs.readdirSync(kept)) if (f !== 'manifest.json' && !names.includes(f) && !before.has(f)) fs.rmSync(path.join(kept, f))
}

let window
let waiting = null // a sign-in that came back before the window was ready
const outside = url => { if (/^https:\/\//.test(url)) void shell.openExternal(url) }

// ---- deck files ----
let file = null // one that was double-clicked before the window was ready
const isDeck = f => /\.(lotusdeck|txt|dec|dek)$/i.test(f)
function readDeck(f) {
  try {
    if (!isDeck(f) || fs.statSync(f).size > 2e6) return null
    app.addRecentDocument(f)
    return { name: path.basename(f), text: fs.readFileSync(f, 'utf8') }
  } catch { return null }
}
function fromOutside(args) {
  const f = args.slice(1).find(a => !a.startsWith('-') && isDeck(a))
  const d = f && readDeck(f)
  if (d) ready ? window.webContents.send('file', d) : (file = d)
}
let ready = false

/** Google and Discord sign-in happen in the normal browser and come back as lotusweft://signed-in?code=… */
function signedIn(args) {
  const url = args.find(a => a.startsWith('lotusweft://'))
  if (window) {
    if (window.isMinimized()) window.restore()
    window.focus()
  }
  if (!url) return
  const query = new URL(url).search
  window && !window.webContents.isLoading() ? window.webContents.send('signed-in', query) : (waiting = query)
}

function open() {
  let spot = read(path.join(app.getPath('userData'), 'window.json')) ?? {}
  // A screen that is no longer plugged in must not swallow the window.
  if (spot.x !== undefined && !screen.getAllDisplays().some(({ workArea: w }) => spot.x < w.x + w.width - 80 && spot.x + spot.width > w.x + 80 && spot.y >= w.y - 10 && spot.y < w.y + w.height - 40)) spot = { width: spot.width, height: spot.height }
  const night = nativeTheme.shouldUseDarkColors
  window = new BrowserWindow({
    width: spot.width ?? 1360, height: spot.height ?? 860, x: spot.x, y: spot.y, minWidth: 720, minHeight: 540,
    show: false, backgroundColor: night ? '#13343c' : '#e6f4f0', title: 'Lotusweft', icon: path.join(inside, 'icon-512.png'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: night ? '#13343c' : '#e6f4f0', symbolColor: night ? '#eee' : '#222', height: 37 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  })
  if (spot.big) window.maximize()
  window.once('ready-to-show', () => window.show())
  window.on('close', () => {
    window.webContents.session.flushStorageData()
    fs.writeFileSync(path.join(app.getPath('userData'), 'window.json'), JSON.stringify({ ...window.getNormalBounds(), big: window.isMaximized() }))
  })
  window.on('closed', () => ((window = null), (ready = false)))
  // A game fills the screen; leaving the table brings the window back as it was.
  let was = null
  window.webContents.on('did-navigate', (_, url) => {
    const table = url.startsWith(HOME + 'play/')
    if (table && was === null) { was = window.isFullScreen(); window.setFullScreen(true) }
    if (!table && was !== null) { window.setFullScreen(was); was = null }
  })
  window.webContents.setWindowOpenHandler(({ url }) => (outside(url), { action: 'deny' }))
  window.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(HOME)) { e.preventDefault(); outside(url) } })
  window.webContents.session.setPermissionRequestHandler((_, what, yes) => yes(['clipboard-sanitized-write', 'persistent-storage', 'fullscreen'].includes(what)))
  void window.loadURL(HOME)
}

/** Used when building: starts for real and only succeeds if the cards load and the first page shows. */
async function check() {
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 1000))
    if (await window.webContents.executeJavaScript("!!document.querySelector('.strangers button, .strangers .card')").catch(() => false)) return app.exit(0)
  }
  app.exit(1)
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.setAsDefaultProtocolClient('lotusweft')
  app.on('second-instance', (_, args) => (signedIn(args), fromOutside(args)))
  app.on('window-all-closed', () => app.quit())
  ipcMain.on('outside', (_, url) => typeof url === 'string' && outside(url))
  ipcMain.handle('waiting', () => { const w = waiting; waiting = null; return w })
  const filters = [{ name: 'Decks', extensions: ['lotusdeck', 'txt', 'dec', 'dek'] }]
  ipcMain.handle('open-file', async () => {
    const r = await dialog.showOpenDialog(window, { title: 'Open a deck file', filters, properties: ['openFile'] })
    return r.canceled ? null : readDeck(r.filePaths[0])
  })
  ipcMain.handle('save-file', async (_, name, text) => {
    const kind = name.endsWith('.txt') ? { name: 'Text', extensions: ['txt'] } : { name: 'Lotusweft deck', extensions: ['lotusdeck'] }
    const r = await dialog.showSaveDialog(window, { title: 'Save a copy', defaultPath: path.join(app.getPath('documents'), String(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '')), filters: [kind] })
    if (r.canceled || !r.filePath) return false
    fs.writeFileSync(r.filePath, String(text))
    app.addRecentDocument(r.filePath)
    return true
  })
  ipcMain.on('files-ready', () => { ready = true; if (file) window.webContents.send('file', file); file = null })
  ipcMain.on('colors', (_, color, symbolColor) => { if ([color, symbolColor].every(c => /^#[0-9a-f]{6}$/.test(c))) try { window?.setTitleBarOverlay?.({ color, symbolColor, height: 37 }) } catch {} })
  ipcMain.on('zoom', (_, way) => { const w = window.webContents; w.setZoomLevel(way ? Math.max(-3, Math.min(4, w.getZoomLevel() + way * 0.5)) : 0) })
  ipcMain.on('full-screen', () => window.setFullScreen(!window.isFullScreen()))
  ipcMain.on('quit', () => window.close())
  ipcMain.on('version', e => { e.returnValue = app.getVersion() })
  app.whenReady().then(() => {
    // The menus are drawn in the window's own caption.
    Menu.setApplicationMenu(null)
    const from = dataFolder()
    serve(from)
    signedIn(process.argv)
    fromOutside(process.argv)
    open()
    if (process.argv.includes('--check')) return void check()
    setTimeout(() => void freshData(from).catch(() => {}), 15000)
    let updater = null
    ipcMain.handle('check-update', async () => {
      if (!updater) return 'This copy does not update itself'
      const r = await updater.checkForUpdates().catch(() => null)
      return !r ? 'Could not check. Are you online?' : r.isUpdateAvailable ? `Version ${r.updateInfo.version} is downloading` : 'You have the newest version'
    })
    if (app.isPackaged && process.platform === 'win32') {
      const { autoUpdater } = require('electron-updater')
      updater = autoUpdater
      autoUpdater.on('update-downloaded', () => window?.webContents.send('update'))
      ipcMain.on('restart', () => autoUpdater.quitAndInstall(true, true))
      void autoUpdater.checkForUpdates()?.catch(() => {})
    }
  })
}
