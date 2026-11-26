const { contextBridge } = require('electron')

contextBridge.exposeInMainWorld('agencyDesktop', {
  isDesktopApp: true,
  platform: process.platform,
})
