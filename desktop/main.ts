/**
 * The desktop program: the page in a window of its own, with the server inside.
 *
 * The page is served from receptbanken://app/, which only this program answers: files from
 * web/, and /api/… from server/api.ts over a named pipe. So nothing listens on this computer's
 * network but the phone's listener, and the page keeps one address (its theme is stored by it).
 */
import './hidden.ts'
import { channel, first } from './bank.ts'
import { app, BrowserWindow, ipcMain, Menu, net, protocol, screen, session, shell, type Rectangle } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, request as pipeRequest } from 'node:http'
import { join, normalize } from 'node:path'
import { Readable } from 'node:stream'
import type { ReadableStream } from 'node:stream/web'
import { pathToFileURL } from 'node:url'
import { handleApiRequest } from '../server/api.ts'
import { startAi } from './ai.ts'
import { startLanListener } from '../server/lan.ts'
import { lookForUpdates, readyVersion, restartIntoUpdate } from './updates.ts'
import { locale, say } from '../src/language.ts'

const WEB = join(__dirname, 'web')
const HOME = 'receptbanken://app/'
/** Only this process knows the name, so no other program finds the API. */
const PIPE = `\\\\.\\pipe\\receptbanken-${randomUUID()}`
const TITLE_BAR = 42

// Dates and numbers in the page's own fields are written as in Swedish, whatever Windows is set to.
app.commandLine.appendSwitch('lang', locale())

protocol.registerSchemesAsPrivileged([
  { scheme: 'receptbanken', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
])

// ---------------------------------------------------------------------------
// The page and its API
// ---------------------------------------------------------------------------

/** Nothing but the program's own files runs; the one inline script (the theme, before the page draws) by its hash. */
function contentPolicy(): string {
  const html = readFileSync(join(WEB, 'index.html'), 'utf8')
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    ([, code]) => `'sha256-${createHash('sha256').update(code!.replaceAll('\r\n', '\n')).digest('base64')}'`,
  )
  return [
    "default-src 'self'",
    `script-src 'self' ${inline.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    // The photos to choose from (server/photos.ts); the chosen one is saved in the bank.
    `img-src 'self' data: blob: https://images.pexels.com https://thumb.wikimedia.org https://upload.wikimedia.org${process.env.RECEPTBANKEN_PROVKALLOR ? ` ${process.env.RECEPTBANKEN_PROVKALLOR}/` : ''}`,
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'none'",
  ].join('; ')
}

function serveApi(): Promise<void> {
  const server = createServer((req, res) => {
    handleApiRequest(req, res).catch((error: Error) => {
      res.statusCode = 500
      res.end(JSON.stringify({ error: error.message }))
    })
  })
  return new Promise((resolve, reject) => {
    server.on('error', reject)
    server.listen(PIPE, resolve)
  })
}

/** Pass a request from the page to the API and its answer back. */
function callApi(request: Request, url: URL): Promise<Response> {
  return new Promise((resolve, reject) => {
    const call = pipeRequest(
      { socketPath: PIPE, path: url.pathname + url.search, method: request.method, headers: Object.fromEntries(request.headers) },
      (answer) => {
        const headers = new Headers()
        for (const [key, value] of Object.entries(answer.headers)) if (value !== undefined) headers.set(key, String(value))
        const status = answer.statusCode ?? 500
        const empty = status === 204 || status === 304
        resolve(new Response(empty ? null : (Readable.toWeb(answer) as unknown as ConstructorParameters<typeof Response>[0]), { status, headers }))
      },
    )
    call.on('error', reject)
    if (request.body) Readable.fromWeb(request.body as unknown as ReadableStream).on('error', reject).pipe(call)
    else call.end()
  })
}

function servePage(): void {
  const policy = contentPolicy()
  protocol.handle('receptbanken', async (request) => {
    const url = new URL(request.url)
    if (url.host !== 'app') return new Response('Not found', { status: 404 })
    if (url.pathname.startsWith('/api/')) return callApi(request, url)
    const file = normalize(join(WEB, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)))
    if (!file.startsWith(WEB) || !existsSync(file)) return new Response('Not found', { status: 404 })
    const answer = await net.fetch(pathToFileURL(file).href)
    const headers = new Headers(answer.headers)
    headers.set('Content-Security-Policy', policy)
    return new Response(answer.body, { status: answer.status, headers })
  })
}

// ---------------------------------------------------------------------------
// The window
// ---------------------------------------------------------------------------

const placeFile = () => join(app.getPath('userData'), 'fonster.json')

type Place = Partial<Rectangle> & { maximized?: boolean }

/** Where the window was last, unless that screen is gone. */
function lastPlace(): Place {
  try {
    const place = JSON.parse(readFileSync(placeFile(), 'utf8')) as Rectangle & { maximized: boolean }
    const seen = screen.getAllDisplays().some(({ workArea: a }) =>
      place.x < a.x + a.width - 100 && place.x + place.width > a.x + 100 && place.y >= a.y - 10 && place.y < a.y + a.height - 100)
    return seen ? place : {}
  } catch {
    return {}
  }
}

/** The title bar's ground and the colour of Windows' three buttons: --paper-sunk and --ink-soft in src/index.css. */
const buttonColours = (dark: boolean) =>
  dark ? { color: '#0f1513', symbolColor: '#a9b6ae' } : { color: '#f4ecd6', symbolColor: '#55625c' }

let main: BrowserWindow | null = null

const openOutside = (address: string): void => {
  if (/^https?:\/\//.test(address)) void shell.openExternal(address)
}

function openWindow(): void {
  const { maximized, ...place } = lastPlace()
  const window = new BrowserWindow({
    width: 1360,
    height: 900,
    ...place,
    minWidth: 680,
    minHeight: 520,
    title: channel.name,
    show: false,
    backgroundColor: '#fbf6e9',
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...buttonColours(false), height: TITLE_BAR },
    webPreferences: { preload: join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, spellcheck: false, offscreen: Boolean(process.env.RECEPTBANKEN_DOLD) },
  })
  main = window
  // A trial draws the page without a window on the user's screen (scripts/desktop-prov.ts).
  if (!process.env.RECEPTBANKEN_DOLD) {
    window.once('ready-to-show', () => {
      if (maximized) window.maximize()
      window.show()
    })
  }
  window.on('close', () => {
    try {
      writeFileSync(placeFile(), JSON.stringify({ ...window.getNormalBounds(), maximized: window.isMaximized() }))
    } catch {
      // Not worth stopping the close for: the window opens at its first size next time.
    }
  })
  window.on('closed', () => (main = null))

  // Links to the web open in the user's own browser; the window never leaves the app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(HOME)) return
    event.preventDefault()
    openOutside(url)
  })
  // The mouse's back and forward buttons, as in a browser.
  window.on('app-command', (_, command) => {
    const history = window.webContents.navigationHistory
    if (command === 'browser-backward' && history.canGoBack()) history.goBack()
    if (command === 'browser-forward' && history.canGoForward()) history.goForward()
  })
  window.webContents.on('context-menu', (_, { isEditable, selectionText, editFlags }) => {
    const items: Electron.MenuItemConstructorOptions[] = []
    if (isEditable) items.push({ role: 'cut', label: say('Klipp ut'), enabled: editFlags.canCut })
    if (isEditable || selectionText.trim()) items.push({ role: 'copy', label: say('Kopiera'), enabled: editFlags.canCopy })
    if (isEditable) items.push({ role: 'paste', label: say('Klistra in'), enabled: editFlags.canPaste })
    if (items.length > 0) Menu.buildFromTemplate(items).popup({ window })
  })
  void window.loadURL(HOME)
}

/** No menu is shown; it is here for its keys. */
function keys(): void {
  const back = (step: 'goBack' | 'goForward') => () => main?.webContents.navigationHistory[step]()
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: say('Visa'),
        submenu: [
          { label: say('Bakåt'), accelerator: 'Alt+Left', click: back('goBack') },
          { label: say('Framåt'), accelerator: 'Alt+Right', click: back('goForward') },
          { role: 'reload' },
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomIn', accelerator: 'CommandOrControl+=' },
          { role: 'zoomOut' },
          { role: 'togglefullscreen' },
          { role: 'toggleDevTools' },
        ],
      },
    ]),
  )
}

ipcMain.on('om', (event) => (event.returnValue = { name: channel.name, version: app.getVersion(), ai: channel.ai, languages: channel.languages }))
ipcMain.on('tema', (_, dark: boolean) => {
  main?.setTitleBarOverlay({ ...buttonColours(dark), height: TITLE_BAR })
  main?.setBackgroundColor(dark ? '#131a17' : '#fbf6e9')
})
ipcMain.handle('uppdatering-klar', () => readyVersion())
ipcMain.on('starta-om', () => void restartIntoUpdate())

if (!first) app.quit()
else {
  app.on('second-instance', () => {
    if (main?.isMinimized()) main.restore()
    main?.focus()
  })
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(async () => {
    // The page copies text and pictures; it needs nothing else of the computer.
    session.defaultSession.setPermissionRequestHandler((_, permission, answer) => answer(permission === 'clipboard-sanitized-write'))
    // A file to keep: where is asked, beginning in Documents.
    session.defaultSession.on('will-download', (_, item) => {
      const name = item.getFilename()
      const hidden = process.env.RECEPTBANKEN_DOLD
      if (hidden) item.setSavePath(join(app.getPath('userData'), name))
      else item.setSaveDialogOptions({ title: say('Spara en säkerhetskopia'), defaultPath: join(app.getPath('documents'), name) })
    })
    if (channel.ai) startAi()
    servePage()
    await serveApi()
    // A hidden trial listens only when it is told where, and then to this computer alone.
    if (!process.env.RECEPTBANKEN_DOLD || process.env.RECEPTBANKEN_LAN_PORT) {
      startLanListener((message) => console.warn(message), () => main?.webContents.send('telefonen'))
    }
    keys()
    openWindow()
    lookForUpdates((version) => main?.webContents.send('uppdatering', version))
  })
}
