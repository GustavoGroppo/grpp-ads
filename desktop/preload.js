const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('agencyDesktop', {
  isDesktopApp: true,
  platform: process.platform,
  captureHtmlToPng: (payload) => ipcRenderer.invoke('agency:capture-html-png', payload),
  copyPngToClipboard: (dataUrl) => ipcRenderer.invoke('agency:copy-png-clipboard', dataUrl),
})
