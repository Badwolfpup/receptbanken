/**
 * The first thing the program runs: Velopack's own start (it may install, update or remove the
 * program and exit), then which bank this copy works on. Everything in scripts/lib/paths.ts is
 * decided when it is loaded, so main.ts imports this file before the server.
 */
import { app, dialog } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { VelopackApp } from 'velopack'
import { saveCopy } from '../server/copies.ts'
import { guessLanguage, isLanguage, say, setLanguage } from '../src/language.ts'

if (app.isPackaged) VelopackApp.build().run()

/** Written beside the program when it is packed (scripts/desktop.ts). */
type Channel = {
  /** In the title bar and on the Start menu: "Receptbanken test". */
  name: string
  /** The folder that holds data/ and drafts/; null for one of the program's own making in Documents. */
  bank: string | null
  /** Where newer versions are: a folder, or a page on GitHub. */
  updates: string
  /** An AI built in, with a key of the user's: theirs alone. Everyone else sets one going with their own (2026-12-30, the user). */
  ai: boolean
  /** The language can be chosen; the user's own is Swedish. */
  languages: boolean
}

const packed = JSON.parse(readFileSync(join(__dirname, 'kanal.json'), 'utf8')) as Channel

// The variables are for trying the program on a copy, without touching the user's bank or settings.
export const channel = {
  name: packed.name,
  bank: process.env.RECEPTBANKEN_ROT ?? packed.bank ?? join(app.getPath('documents'), 'Receptbanken'),
  updates: process.env.RECEPTBANKEN_UPPDATERINGAR ?? packed.updates,
  ai: packed.ai === true,
  languages: packed.languages === true,
}
if (process.env.RECEPTBANKEN_PROFIL) app.setPath('userData', process.env.RECEPTBANKEN_PROFIL)

/** Windows' language until the bank has one of its own. */
function speak(): void {
  if (!channel.languages) return setLanguage('sv')
  const settings = join(channel.bank, 'data', 'installningar.json')
  try {
    if (existsSync(settings)) {
      const { language } = JSON.parse(readFileSync(settings, 'utf8')) as { language?: unknown }
      return setLanguage(isLanguage(language) ? language : 'sv')
    }
  } catch {
    // The server says what is wrong with the file.
  }
  setLanguage(guessLanguage(process.env.RECEPTBANKEN_SPRAK ? [process.env.RECEPTBANKEN_SPRAK] : app.getPreferredSystemLanguages()))
}
speak()

// The user's own folder may be missing because it was moved: only a bank of the program's own making is begun anew.
if (packed.bank === null) mkdirSync(join(channel.bank, 'data', 'recipes'), { recursive: true })
if (!existsSync(join(channel.bank, 'data', 'recipes'))) {
  dialog.showErrorBox(say('Hittar inte recepten'), say('Receptbanken väntar sig dem i {0}. Har mappen flyttats eller bytt namn?', channel.bank))
  app.exit(1)
}
process.env.RECEPTBANKEN_ROT = channel.bank

/**
 * A copy of the user's own files, taken the first time another version starts and before it has
 * read or written anything: whatever a new version does wrong, the files as the old one left them
 * are in kopior/.
 */
function copyBeforeNewVersion(): void {
  const seen = join(app.getPath('userData'), 'senaste-version.txt')
  const version = app.getVersion()
  if (existsSync(seen) && readFileSync(seen, 'utf8').trim() === version) return
  saveCopy(channel.bank, version)
  mkdirSync(app.getPath('userData'), { recursive: true })
  writeFileSync(seen, version)
}

// Two copies of the program share one bank: only the first may touch it, and main.ts shows its window.
export const first = app.requestSingleInstanceLock()
if (first && app.isPackaged) {
  try {
    copyBeforeNewVersion()
  } catch (error) {
    dialog.showErrorBox(say('Ingen säkerhetskopia'), say('Den nya versionen startar inte utan en kopia av dina uppgifter, och den gick inte att spara.\n\n{0}', (error as Error).message))
    app.exit(1)
  }
}
