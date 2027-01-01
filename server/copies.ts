/**
 * Copies of the bank in kopior/, taken before something could go wrong with it: a new version of
 * the program (desktop/bank.ts), a backup read in (server/backup.ts). Takes the bank's folder as an
 * argument and imports nothing of the app, since bank.ts runs before the app knows where it is.
 */
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'

/** How many are kept. Each is a few MB: the pictures are not in it. */
const KEEP = 10

const stamp = (time: Date) => time.toLocaleString('sv-SE').replace(' ', '_').replaceAll(':', '-')

/**
 * Takes an old copy away. Windows is not done with a file the moment it is deleted, so the folder may still seem
 * full: tried again, and otherwise left until next time. Never an error: the new copy is safe, and on 2026-12-30
 * an old one that would not go stopped the program from starting.
 */
function removeOld(dir: string): void {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  } catch (error) {
    console.warn(`${dir} gick inte att ta bort: ${(error as Error).message}`)
  }
}

/** The JSON of data/ and drafts/ as it is now. Not the pictures: they are large, and nothing rewrites them. */
export function saveCopy(bank: string, before: string): void {
  const copies = join(bank, 'kopior')
  const name = `${stamp(new Date())}_fore-${before}`
  for (const part of ['data', 'drafts']) {
    const from = join(bank, part)
    if (!existsSync(from)) continue
    cpSync(from, join(copies, name, part), {
      recursive: true,
      filter: (path) => !['images', '.cache'].includes(relative(from, path).split(sep)[0]!),
    })
  }
  // Names start with the time, so the oldest sort first. Only folders named as ours are removed.
  const ours = readdirSync(copies).filter((f) => /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_fore-/.test(f)).sort()
  for (const old of ours.slice(0, -KEEP)) removeOld(join(copies, old))
}

/** How long what a phone has replaced is kept. */
const DAYS = 30

/** Only the files about to be replaced or taken away, laid as they lie in the bank. Kept by age, not counted among the whole copies above. */
export function copyReplaced(bank: string, paths: readonly string[], by: string): void {
  if (paths.length === 0) return
  const all = join(bank, 'kopior', by)
  const now = stamp(new Date())
  for (const path of paths) {
    const to = join(all, now, path)
    mkdirSync(dirname(to), { recursive: true })
    // Twice within a second: the first one is what was there before the sync.
    if (!existsSync(to)) copyFileSync(join(bank, path), to)
  }
  const oldest = stamp(new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000))
  for (const name of readdirSync(all)) if (/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/.test(name) && name < oldest) removeOld(join(all, name))
}
