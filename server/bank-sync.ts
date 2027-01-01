/**
 * The computer's side of the sync with a connected phone (src/bankSync.ts): what the bank holds, the files the
 * phone asks for, and the ones it has changed. Before anything here is replaced or taken away it is copied to
 * kopior/ (server/copies.ts).
 */

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { readText, writeAtomic } from '../scripts/lib/files.ts'
import { IMAGES_DIR, ROOT } from '../scripts/lib/paths.ts'
import { isPicture, isText } from '../src/bankFiles.ts'
import { SYNC_FORMAT, type BankState, type Mark } from '../src/bankSync.ts'
import { bankTexts, checkText } from './backup.ts'
import { copyReplaced } from './copies.ts'
import { keepSettings } from './settings.ts'
import { say } from '../src/language.ts'

const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 24)

/** A phone asks every twenty seconds: a file is only read again when it has been written since. */
const known = new Map<string, Mark & { size: number }>()
function markOf(path: string): Mark | null {
  const file = join(ROOT, path)
  if (!existsSync(file)) return null
  const { size, mtimeMs } = statSync(file)
  const before = known.get(path)
  if (before && before.size === size && before.time === mtimeMs) return before
  const mark = { hash: hash(readText(file)), time: mtimeMs, size }
  known.set(path, mark)
  return mark
}

function pictures(): Record<string, string> {
  const all: Record<string, string> = {}
  const look = (dir: string) => {
    if (!existsSync(join(IMAGES_DIR, dir))) return
    for (const entry of readdirSync(join(IMAGES_DIR, dir), { withFileTypes: true })) {
      const file = dir ? `${dir}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        if (!dir && entry.name !== 'mobilbilder') look(file)
      } else if (/\.(jpe?g|png|webp|avif)$/i.test(entry.name)) {
        const { size, mtimeMs } = statSync(join(IMAGES_DIR, file))
        all[file] = `${size}-${Math.round(mtimeMs)}`
      }
    }
  }
  look('')
  return all
}

export function bankState(have: string | null): BankState | { same: true } {
  keepSettings()
  const files: Record<string, Mark> = {}
  for (const path of bankTexts()) {
    const { hash, time } = markOf(path)!
    files[path] = { hash, time }
  }
  const state = { format: SYNC_FORMAT, files, pictures: pictures() }
  const mark = hash(JSON.stringify([Object.entries(files).map(([path, m]) => [path, m.hash]), state.pictures]))
  return have === mark ? { same: true } : { ...state, mark }
}

const Path = z.string().refine(isText, say('Ingen fil i receptbanken'))
export const WantedFilesSchema = z.object({ paths: z.array(Path).max(5000) })
export const bankFiles = ({ paths }: z.infer<typeof WantedFilesSchema>): Record<string, string> =>
  Object.fromEntries(paths.filter((p) => existsSync(join(ROOT, p))).map((p) => [p, readText(join(ROOT, p))]))

export const ChangesSchema = z.object({
  format: z.number(),
  changes: z.array(z.object({ path: Path, text: z.string().nullable(), was: z.string().nullable() })).max(5000),
})
/** All of them or none, when one is not what it says; `refused` are those that have been written here meanwhile. */
export function takeChanges({ format, changes }: z.infer<typeof ChangesSchema>): { refused: string[] } {
  if (format !== SYNC_FORMAT) throw new Error(say('Appen och programmet har olika versioner. Uppdatera båda.'))
  for (const { path, text } of changes) {
    try {
      if (text !== null) checkText(path, text)
    } catch {
      throw new Error(say('{0} från telefonen går inte att läsa. Uppdatera programmet på datorn.', path))
    }
  }
  const now = new Map(changes.map(({ path }) => [path, markOf(path)?.hash ?? null]))
  const right = changes.filter(({ path, was }) => now.get(path) === was)
  copyReplaced(ROOT, right.map((c) => c.path).filter((path) => now.get(path) !== null), 'synk')
  for (const { path, text } of right) {
    if (text !== null) writeAtomic(join(ROOT, path), text)
    else if (now.get(path) !== null) unlinkSync(join(ROOT, path))
  }
  return { refused: changes.filter((c) => !right.includes(c)).map((c) => c.path) }
}

export const PictureSchema = z.object({ file: z.string().refine((f) => isPicture(`data/images/${f}`), say('Ingen bild i receptbanken')), base64: z.string() })
/** The version it has here, so the phone knows it is the same picture. */
export function takePicture({ file, base64 }: z.infer<typeof PictureSchema>): { version: string } {
  const bytes = Buffer.from(base64, 'base64')
  const kind = bytes.subarray(0, 12).toString('latin1')
  if (!/^(\xff\xd8\xff|\x89PNG|RIFF....WEBP|....ftyp)/s.test(kind)) throw new Error(say('Det är ingen bild.'))
  copyReplaced(ROOT, existsSync(join(IMAGES_DIR, file)) ? [`data/images/${file}`] : [], 'synk')
  writeAtomic(join(IMAGES_DIR, file), bytes)
  return { version: pictures()[file]! }
}
