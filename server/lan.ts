/**
 * The desktop program's ear on the home network, for the phone app (2026-12-29). A connected phone asks its
 * questions sealed, all to one address (server/phones.ts); each is let through only if it is one of these: what
 * the bank holds, its files, and changes to them (server/bank-sync.ts; the user's yes, 2026-12-29: a connected
 * phone may change everything in the bank, and what it replaces is copied first). "Add a route deliberately."
 * Open to anyone are the app's own version and file, which hold nothing of the user's: the way to a mended app.
 */

import { createServer, ServerResponse, type IncomingMessage } from 'node:http'
import { Readable } from 'node:stream'
import { PICTURES_HEADER, type Question } from '../src/sealed.ts'
import { handleApiRequest } from './api.ts'
import { answerPhone, hasPhones, knows, LAN_PORT, listener, mayHavePictures } from './phones.ts'
import { say } from '../src/language.ts'

const ALLOWED: readonly { method: string; route: RegExp }[] = [
  { method: 'GET', route: /^\/api\/bank\/lage$/ },
  { method: 'POST', route: /^\/api\/bank\/(hamta|andra|bild)$/ },
  // What a phone app from before 2026-12-29 asks, until it has been updated.
  { method: 'GET', route: /^\/api\/mobil\/paket$/ },
  { method: 'PUT', route: /^\/api\/plan$/ },
  { method: 'DELETE', route: /^\/api\/plan\/\d{4}-\d{2}-\d{2}(\/lunch)?$/ },
  { method: 'PUT', route: /^\/api\/inkopslista$/ },
  { method: 'DELETE', route: /^\/api\/inkopslista\/[a-z0-9-]{1,40}$/ },
]
const OPEN = /^\/api\/mobil\/(app|app\.apk)$/
const IMAGE = /^\/api\/images\/.+$/
/** Only "is that you?", for a phone looking for its computer. */
export const HELLO = '/api/mobil/hej'

const allowed = (method: string | undefined, path: string) => ALLOWED.some((a) => a.method === method && a.route.test(path))
const pathOf = (url: string | undefined) => new URL(url ?? '/', 'http://localhost').pathname

/** A photo of 10 MB, sealed. */
const MAX_QUESTION = 20 * 1024 * 1024
async function readAll(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_QUESTION) throw new Error(say('För mycket på en gång'))
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

let changed: () => void = () => undefined

/** The same answer as this computer's own page gets, taken before it goes anywhere. */
async function run({ method, path, body }: Question): Promise<{ status: number; body: string }> {
  if (method === 'GET' && path === HELLO) return { status: 200, body: '{}' }
  if (!allowed(method, pathOf(path))) return { status: 404, body: JSON.stringify({ error: `No ${method} ${pathOf(path)} from the network` }) }
  const req = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), { method, url: path, headers: {} }) as unknown as IncomingMessage
  const res = new ServerResponse(req)
  let said = ''
  res.end = ((chunk?: unknown) => {
    said = chunk === undefined ? '' : String(chunk)
    return res
  }) as typeof res.end
  await handleApiRequest(req, res)
  if (method !== 'GET' && res.statusCode === 200 && pathOf(path) !== '/api/bank/hamta') changed()
  return { status: res.statusCode, body: said }
}

const reply = (res: ServerResponse, status: number, type: string, text: string) => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(text)
}
const refuse = (res: ServerResponse) => reply(res, 403, 'application/json', JSON.stringify({ error: say('Telefonen är inte kopplad till den här datorn.') }))

async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const path = pathOf(req.url)
  const phone = /^\/api\/synk\/([\w-]{8,32})$/.exec(path)
  if (phone && req.method === 'POST') {
    if (!knows(phone[1]!)) return refuse(res)
    const sealed = await answerPhone(phone[1]!, await readAll(req), run)
    return sealed === null ? refuse(res) : reply(res, 200, 'text/plain', sealed)
  }
  const ok =
    req.method === 'GET' && (OPEN.test(path) || (IMAGE.test(path) && (await mayHavePictures(req.headers[PICTURES_HEADER.toLowerCase()]))))
  if (!ok) return refuse(res)
  await handleApiRequest(req, res)
}

/** Starts it, at once if a phone is connected and otherwise when a code is shown. When something else has the port (an older copy of the program closing) it is asked for again until it is free. */
export function startLanListener(warn: (message: string) => void, onChange: () => void): void {
  changed = onChange
  const lan = createServer((req, res) => {
    answer(req, res).catch((error: Error) => {
      warn(`Telefonen: ${error.message}`)
      if (!res.headersSent) reply(res, 500, 'application/json', JSON.stringify({ error: say('Det gick inte.') }))
    })
  })
  const listen = () => lan.listen(LAN_PORT, process.env.RECEPTBANKEN_DOLD ? '127.0.0.1' : '0.0.0.0')
  let tries = 0
  lan.on('listening', () => (listener.state = 'open'))
  lan.on('error', (error: NodeJS.ErrnoException) => {
    listener.state = 'busy'
    if (error.code !== 'EADDRINUSE') return warn(`Telefonens port ${LAN_PORT}: ${error.message}`)
    if (++tries === 40) warn(`Telefonens port ${LAN_PORT} är upptagen, försöker igen var tionde sekund`)
    setTimeout(listen, tries < 40 ? 250 : 10_000).unref()
  })
  listener.start = () => {
    delete listener.start
    listen()
  }
  if (hasPhones()) listener.start()
}
