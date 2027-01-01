/**
 * The bank on the phone (2026-12-29): the same files as in the folder on the computer, held in memory so the
 * server's own code (server/in-phone.ts) can read them at once, and kept in the phone's storage: one file with
 * all of them, and a log of what has changed since, read back when the app is opened.
 *
 * The pictures stay in storage, and only which ones there are is known here.
 */

import { say } from '../../src/language.ts'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { sha256 } from './sha256.ts'

const DIR = Directory.Data
const WHOLE = 'bank.json'
const WHOLE_NEW = 'bank-ny.json'
const LOG = 'bank-logg.txt'
const VERSIONS = 'bilder.json'
export const PICTURE_DIR = 'bilder'

export const ROOT = '/bank'
const PICTURES = `${ROOT}/data/images/`

type Text = { text: string; time: number; hash?: string }
const texts = new Map<string, Text>()
/** Each picture's version: the computer's, or one of the phone's own ("egen-…") until the computer has it. */
export const pictures = new Map<string, string>()
/** Bytes on their way to storage, and those fetched ahead for the backup file. */
const bytes = new Map<string, Uint8Array>()
/** Half written, as scripts/lib/files.ts does it: a real file first when it gets its name. */
const temporary = new Map<string, string | Uint8Array>()

export type Change = { paths: string[]; from: 'here' | 'computer' }
const listeners = new Set<(change: Change) => void>()
export function onBank(listener: (change: Change) => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
let changed = new Set<string>()
/** Says what has been written since last time, to everything that shows it. */
export function tell(from: Change['from']): void {
  if (changed.size === 0) return
  const paths = [...changed]
  changed = new Set()
  for (const listener of listeners) listener({ paths, from })
}

// --- to and from storage --------------------------------------------------------------

type Line = [path: string, text: string | null, time: number]
let lines: Line[] = []
let versionsChanged = false
let work: Promise<void> = Promise.resolve()
let failure: Error | null = null
/** More than this at once, and the whole file is written instead. */
const MANY = 150

const later = (job: () => Promise<unknown>): void => {
  work = work.then(job).then(
    () => undefined,
    (e: Error) => {
      failure ??= e
    },
  )
}
const write = (path: string, data: string) => Filesystem.writeFile({ path, directory: DIR, encoding: Encoding.UTF8, data })
const remove = (path: string) => Filesystem.deleteFile({ path, directory: DIR }).catch(() => undefined)
const read = async (path: string): Promise<string | null> =>
  Filesystem.readFile({ path, directory: DIR, encoding: Encoding.UTF8 }).then(
    ({ data }) => data as string,
    () => null,
  )

/** The new file is whole before the old one goes; the log read over either gives the same bank. */
async function writeWhole(): Promise<void> {
  const all: Line[] = [...texts].map(([path, t]) => [path.slice(ROOT.length + 1), t.text, t.time])
  await write(WHOLE_NEW, JSON.stringify(all))
  await remove(WHOLE)
  await Filesystem.rename({ from: WHOLE_NEW, to: WHOLE, directory: DIR, toDirectory: DIR })
  await remove(LOG)
}

function note(path: string, text: string | null, time: number): void {
  changed.add(path.slice(ROOT.length + 1))
  if (lines.length === 0) {
    later(async () => {
      const now = lines
      lines = []
      if (now.length > MANY) await writeWhole()
      else await Filesystem.appendFile({ path: LOG, directory: DIR, encoding: Encoding.UTF8, data: now.map((l) => `\n${JSON.stringify(l)}`).join('') })
    })
  }
  lines.push([path.slice(ROOT.length + 1), text, time])
}

function noteVersions(): void {
  if (versionsChanged) return
  versionsChanged = true
  later(async () => {
    versionsChanged = false
    await write(VERSIONS, JSON.stringify(Object.fromEntries(pictures)))
  })
}

/** Resolves when everything written is in storage; throws when it could not be. */
export async function saved(): Promise<void> {
  await work
  const e = failure
  failure = null
  if (e) throw new Error(say('Det gick inte att spara i telefonen: {0}', e.message))
}

export async function openFiles(): Promise<void> {
  const [whole, log, versions] = await Promise.all([
    read(WHOLE).then((t) => t ?? read(WHOLE_NEW)),
    read(LOG),
    read(VERSIONS),
  ])
  const put = ([path, text, time]: Line) => (text === null ? texts.delete(`${ROOT}/${path}`) : texts.set(`${ROOT}/${path}`, { text, time }))
  if (whole) (JSON.parse(whole) as Line[]).forEach(put)
  const logged = (log ?? '').split('\n').filter(Boolean)
  for (const line of logged) {
    try {
      put(JSON.parse(line) as Line)
    } catch {
      // The app was closed in the middle of this one: it is as if it was never written.
    }
  }
  for (const [file, version] of Object.entries(JSON.parse(versions ?? '{}') as Record<string, string>)) pictures.set(file, version)
  if (logged.length > MANY) later(writeWhole)
}

// --- pictures -------------------------------------------------------------------------

const toBase64 = (data: Uint8Array): string => {
  let out = ''
  for (let i = 0; i < data.length; i += 0x8000) out += String.fromCharCode(...data.subarray(i, i + 0x8000))
  return btoa(out)
}
export const fromBase64 = (data: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(data), (c) => c.charCodeAt(0))

let number = Date.now()
const ownVersion = () => `egen-${number++}`

const savePicture = (file: string, data: () => Promise<string>) =>
  later(async () => {
    await Filesystem.writeFile({ path: `${PICTURE_DIR}/${file}`, directory: DIR, recursive: true, data: await data() })
    bytes.delete(PICTURES + file)
  })

function putPicture(file: string, data: Uint8Array): void {
  bytes.set(PICTURES + file, data)
  pictures.set(file, ownVersion())
  savePicture(file, async () => toBase64(data))
  noteVersions()
  changed.add(`data/images/${file}`)
}

function dropPicture(file: string): void {
  if (!pictures.delete(file)) return
  bytes.delete(PICTURES + file)
  later(() => remove(`${PICTURE_DIR}/${file}`))
  noteVersions()
  changed.add(`data/images/${file}`)
}

/** The shop's pictures, which the goods had until they were drawn (2026-12-29): 65 MB no file names any more. */
export function dropOld(named: readonly string[]): void {
  for (const file of [...pictures.keys()]) if (/^(katalog|varor|ingredienser)\//.test(file) && !named.includes(file)) dropPicture(file)
}

/** One the computer has sent: already in storage. */
export function pictureCame(file: string, version: string): void {
  pictures.set(file, version)
  noteVersions()
  changed.add(`data/images/${file}`)
}

export async function pictureBytes(file: string): Promise<string> {
  await work
  const { data } = await Filesystem.readFile({ path: `${PICTURE_DIR}/${file}`, directory: DIR })
  return typeof data === 'string' ? data.replace(/^data:[^,]*,/, '') : toBase64(new Uint8Array(await data.arrayBuffer()))
}

/** The bank's pictures into memory, for the backup file; `forgetPictures` when it is made. */
export async function fetchPictures(): Promise<void> {
  for (const file of pictures.keys()) bytes.set(PICTURES + file, fromBase64(await pictureBytes(file)))
}
export const forgetPictures = (): void => bytes.clear()

let base = ''
export async function findPictures(): Promise<void> {
  const { uri } = await Filesystem.getUri({ path: PICTURE_DIR, directory: DIR })
  const { Capacitor } = await import('@capacitor/core')
  base = `${Capacitor.convertFileSrc(uri)}/`
}
/** Nothing at all, rather than the browser's sign for a broken picture. */
const NONE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='
export function pictureUrl(file: string): string {
  const version = pictures.get(file)
  return version === undefined ? NONE : `${base}${file}?v=${version}`
}

// --- as node:fs has it (mobile/bank/node/fs.ts) ------------------------------------------

const missing = (path: string) => Object.assign(new Error(`ENOENT: ${path}`), { code: 'ENOENT' })
const pictureOf = (path: string) => (path.startsWith(PICTURES) ? path.slice(PICTURES.length) : null)
const isFile = (path: string) => texts.has(path) || pictures.has(pictureOf(path) ?? '')

function* everything(): Generator<string> {
  yield* texts.keys()
  for (const file of pictures.keys()) yield PICTURES + file
}

export function exists(path: string): boolean {
  if (isFile(path)) return true
  for (const p of everything()) if (p.startsWith(`${path}/`)) return true
  return false
}

export function readFile(path: string): string | Uint8Array {
  const text = texts.get(path)
  if (text) return text.text
  const data = bytes.get(path)
  if (data) return data
  throw missing(path)
}

export function writeFile(path: string, data: string | Uint8Array, time = Date.now()): void {
  if (path.endsWith('.tmp')) temporary.set(path, data)
  else if (typeof data === 'string') {
    texts.set(path, { text: data, time })
    note(path, data, time)
  } else {
    const file = pictureOf(path)
    if (!file) throw new Error(`Ingen bild: ${path}`)
    putPicture(file, data)
  }
}

export function rename(from: string, to: string): void {
  const data = temporary.get(from) ?? readFile(from)
  if (!temporary.delete(from)) removeFile(from)
  writeFile(to, data)
}

export function removeFile(path: string): void {
  const file = pictureOf(path)
  if (file) return dropPicture(file)
  if (!texts.delete(path)) throw missing(path)
  note(path, null, Date.now())
}

export function copyFile(from: string, to: string): void {
  const file = pictureOf(to)
  if (!file) return writeFile(to, readFile(from))
  const kept = pictureOf(from)
  if (!kept || !pictures.has(kept)) throw missing(from)
  // A shelf's picture for a vara saved from it: read once the one it is copied from is in storage.
  pictures.set(file, ownVersion())
  savePicture(file, async () => (await Filesystem.readFile({ path: `${PICTURE_DIR}/${kept}`, directory: DIR })).data as string)
  noteVersions()
  changed.add(`data/images/${file}`)
}

/** Empty for a folder that is not there: on the phone a folder is only its files' names. */
export function listDir(path: string): Map<string, boolean> {
  const inside = new Map<string, boolean>()
  for (const p of everything()) {
    if (!p.startsWith(`${path}/`)) continue
    const rest = p.slice(path.length + 1)
    const cut = rest.indexOf('/')
    inside.set(cut < 0 ? rest : rest.slice(0, cut), cut < 0)
  }
  return inside
}

/** A picture's size and time are what its version is made of (server/api.ts, mobilePackage). */
export function stat(path: string): { size: number; mtimeMs: number } {
  const text = texts.get(path)
  if (text) return { size: text.text.length, mtimeMs: text.time }
  const [size, time] = (pictures.get(pictureOf(path) ?? '') ?? '0-0').split('-').map(Number)
  if (!isFile(path)) throw missing(path)
  return { size: size || 0, mtimeMs: time || 0 }
}

// --- for the sync (mobile/bank/sync.ts) ----------------------------------------------------

export function hashOf(path: string): { hash: string; time: number } | null {
  const t = texts.get(`${ROOT}/${path}`)
  return t ? { hash: (t.hash ??= sha256(t.text).slice(0, 24)), time: t.time } : null
}
export const textOf = (path: string): string | null => texts.get(`${ROOT}/${path}`)?.text ?? null
export const textPaths = (): string[] => [...texts.keys()].map((p) => p.slice(ROOT.length + 1))

/** The backup file, in the phone's Dokument where other apps find it. */
export async function saveDocument(name: string, content: Blob): Promise<string> {
  await Filesystem.requestPermissions()
  await Filesystem.writeFile({ path: name, directory: Directory.Documents, data: toBase64(new Uint8Array(await content.arrayBuffer())) })
  return say('Sparad i mappen Dokument på telefonen: {0}', name)
}
