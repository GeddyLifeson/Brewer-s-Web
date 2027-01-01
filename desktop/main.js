// The Lotusweft program for Windows. It shows the same app as the website, from files
// inside the program, so it needs no internet. When there is internet it quietly fetches
// newer card data for the next start, and newer versions of itself.
const { app, BrowserWindow, Menu, ipcMain, net, protocol, shell } = require('electron')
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
  const spot = read(path.join(app.getPath('userData'), 'window.json')) ?? {}
  window = new BrowserWindow({
    width: spot.width ?? 1360, height: spot.height ?? 860, x: spot.x, y: spot.y, minWidth: 380, minHeight: 560,
    show: false, backgroundColor: '#1d2530', title: 'Lotusweft', icon: path.join(inside, 'icon-512.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  })
  if (spot.big) window.maximize()
  window.once('ready-to-show', () => window.show())
  window.on('close', () => {
    window.webContents.session.flushStorageData()
    fs.writeFileSync(path.join(app.getPath('userData'), 'window.json'), JSON.stringify({ ...window.getNormalBounds(), big: window.isMaximized() }))
  })
  window.on('closed', () => (window = null))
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
  app.on('second-instance', (_, args) => signedIn(args))
  app.on('window-all-closed', () => app.quit())
  ipcMain.on('outside', (_, url) => typeof url === 'string' && outside(url))
  ipcMain.handle('waiting', () => { const w = waiting; waiting = null; return w })
  app.whenReady().then(() => {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'Lotusweft', submenu: [{ role: 'reload', label: 'Start again' }, { role: 'quit', label: 'Close' }] },
      { label: 'View', submenu: [{ role: 'zoomIn', label: 'Bigger' }, { role: 'zoomOut', label: 'Smaller' }, { role: 'resetZoom', label: 'Normal size' }, { role: 'togglefullscreen', label: 'Full screen' }] },
    ]))
    const from = dataFolder()
    serve(from)
    signedIn(process.argv)
    open()
    if (process.argv.includes('--check')) return void check()
    setTimeout(() => void freshData(from).catch(() => {}), 15000)
    if (app.isPackaged && process.platform === 'win32') {
      const { autoUpdater } = require('electron-updater')
      autoUpdater.on('update-downloaded', () => window?.webContents.send('update'))
      ipcMain.on('restart', () => autoUpdater.quitAndInstall())
      void autoUpdater.checkForUpdates()?.catch(() => {})
    }
  })
}
