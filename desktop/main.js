const { app, BrowserWindow, Menu, clipboard, ipcMain, nativeImage, nativeTheme, shell } = require('electron')
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')

nativeTheme.themeSource = 'dark'

const BACKEND_PORT = 8000
const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`

let mainWindow = null
let backendProcess = null

function resolveBackendDir() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'backend')
  }
  return path.resolve(__dirname, '..', 'backend')
}

function resolveFrontendDistIndex() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'frontend', 'dist', 'index.html')
  }
  return path.resolve(__dirname, '..', 'frontend', 'dist', 'index.html')
}

function resolvePythonExecutable(backendDir) {
  const candidates =
    process.platform === 'win32'
      ? [path.join(backendDir, '.venv', 'Scripts', 'python.exe'), 'python', 'py']
      : [path.join(backendDir, '.venv', 'bin', 'python'), 'python3', 'python']

  for (const candidate of candidates) {
    if (!candidate.includes(path.sep) || fs.existsSync(candidate)) {
      return candidate
    }
  }
  return process.platform === 'win32' ? 'python' : 'python3'
}

function checkHealth() {
  return new Promise((resolve) => {
    const req = http.get(`${BACKEND_URL}/health`, (res) => {
      resolve(res.statusCode === 200)
    })
    req.on('error', () => resolve(false))
    req.setTimeout(800, () => {
      req.destroy()
      resolve(false)
    })
  })
}

async function waitForBackend(timeoutMs = 9000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (await checkHealth()) return true
    await new Promise((r) => setTimeout(r, 250))
  }
  return false
}

function startBackend() {
  const backendDir = resolveBackendDir()
  const pythonExec = resolvePythonExecutable(backendDir)

  try {
    backendProcess = spawn(
      pythonExec,
      ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(BACKEND_PORT)],
      {
        cwd: backendDir,
        windowsHide: true,
        stdio: 'ignore',
      },
    )
    backendProcess.on('error', () => {
      backendProcess = null
    })
  } catch {
    backendProcess = null
  }
}

function stopBackend() {
  if (backendProcess && !backendProcess.killed) {
    try {
      backendProcess.kill()
    } catch {
      // Ignore cleanup errors
    }
    backendProcess = null
  }
}

async function createWindow() {
  Menu.setApplicationMenu(null)

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: 'Agency OS',
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'hiddenInset' }
      : {
          titleBarStyle: 'hidden',
          titleBarOverlay: {
            color: '#09090b',
            symbolColor: '#e4e4e7',
            height: 34,
          },
        }),
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  mainWindow.setMenuBarVisibility(false)

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  await mainWindow.loadFile(path.join(__dirname, 'splash.html'))

  try {
    await mainWindow.webContents.session.clearCache()
  } catch {
    // Ignore cache clear failure
  }

  const alreadyUp = await checkHealth()
  if (!alreadyUp) {
    startBackend()
  }

  const backendReady = alreadyUp || (await waitForBackend(16000))
  if (backendReady) {
    await mainWindow.loadURL(BACKEND_URL)
  } else {
    const distIndex = resolveFrontendDistIndex()
    if (fs.existsSync(distIndex)) {
      await mainWindow.loadFile(distIndex)
    } else {
      await mainWindow.loadURL('http://localhost:5173')
    }
  }
}

ipcMain.handle('agency:copy-png-clipboard', async (_event, dataUrl) => {
  try {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      return false
    }
    const img = nativeImage.createFromDataURL(dataUrl)
    if (img.isEmpty()) return false
    clipboard.writeImage(img)
    return true
  } catch {
    return false
  }
})

ipcMain.handle('agency:capture-html-png', async (_event, payload) => {
  const htmlCode = typeof payload?.html === 'string' ? payload.html : ''
  const viewportWidth = Number(payload?.width) || 1240
  if (!htmlCode) return ''

  const tmpFile = path.join(
    os.tmpdir(),
    `agency-lp-${Date.now()}-${Math.random().toString(16).slice(2)}.html`,
  )
  let captureWin = null
  try {
    fs.writeFileSync(tmpFile, htmlCode, 'utf-8')
    captureWin = new BrowserWindow({
      show: false,
      width: viewportWidth,
      height: 900,
      enableLargerThanScreen: true,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
      },
    })
    await captureWin.loadFile(tmpFile)
    const fullHeight = await captureWin.webContents.executeJavaScript(`
      (async () => {
        if (document.fonts && document.fonts.ready) {
          try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2000))]) } catch {}
        }
        const imgs = Array.from(document.images || [])
        await Promise.race([
          Promise.all(imgs.map(i => i.complete ? Promise.resolve() : new Promise(r => { i.onload = r; i.onerror = r }))),
          new Promise(r => setTimeout(r, 2000)),
        ])
        return Math.min(Math.max(document.documentElement.scrollHeight, document.body.scrollHeight), 9500)
      })()
    `)
    captureWin.webContents.debugger.attach('1.3')
    await captureWin.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {
      width: viewportWidth,
      height: Number(fullHeight) || 2800,
      deviceScaleFactor: viewportWidth < 600 ? 2 : 1.2,
      mobile: viewportWidth < 600,
    })
    await new Promise((r) => setTimeout(r, 120))
    const shot = await captureWin.webContents.debugger.sendCommand('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      fromSurface: true,
    })
    return shot?.data ? `data:image/png;base64,${shot.data}` : ''
  } catch {
    return ''
  } finally {
    try {
      captureWin?.webContents?.debugger?.detach()
    } catch {
      // Ignore detach failure
    }
    try {
      captureWin?.destroy()
    } catch {
      // Ignore destroy failure
    }
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile)
    } catch {
      // Ignore temp delete failure
    }
  }
})

app.whenReady().then(() => {
  void createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  stopBackend()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('will-quit', () => {
  stopBackend()
})
