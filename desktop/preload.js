const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('program', {
  version: ipcRenderer.sendSync('version'),
  openFile: () => ipcRenderer.invoke('open-file'),
  saveFile: (name, text) => ipcRenderer.invoke('save-file', name, text),
  onFile: f => { ipcRenderer.removeAllListeners('file'); ipcRenderer.on('file', (_, d) => f(d)); ipcRenderer.send('files-ready') },
  colors: (back, ink) => ipcRenderer.send('colors', back, ink),
  zoom: way => ipcRenderer.send('zoom', way),
  fullScreen: () => ipcRenderer.send('full-screen'),
  quit: () => ipcRenderer.send('quit'),
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  outside: url => ipcRenderer.send('outside', url),
  waiting: () => ipcRenderer.invoke('waiting'),
  onSignedIn: f => void ipcRenderer.on('signed-in', (_, query) => f(query)),
  onUpdate: f => void ipcRenderer.on('update', () => f()),
  restart: () => ipcRenderer.send('restart'),
})
