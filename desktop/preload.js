const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('program', {
  outside: url => ipcRenderer.send('outside', url),
  waiting: () => ipcRenderer.invoke('waiting'),
  onSignedIn: f => void ipcRenderer.on('signed-in', (_, query) => f(query)),
  onUpdate: f => void ipcRenderer.on('update', () => f()),
  restart: () => ipcRenderer.send('restart'),
})
