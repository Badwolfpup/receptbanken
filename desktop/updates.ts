/**
 * Newer versions of the program: looked for in the channel's place, fetched at once, and put in
 * place when the user presses "Starta om" — or with the next start, which Velopack does by itself.
 */
import { app } from 'electron'
import { UpdateManager } from 'velopack'
import { channel } from './bank.ts'
import { Newest } from './newest.ts'

/** A folder on this computer costs nothing to look in; GitHub answers 60 times an hour. */
const EVERY = channel.updates.startsWith('https:') ? 3 * 60 * 60_000 : 60_000
/** How long "Starta om" waits for a version later than the one fetched. */
const PATIENCE = 30_000

let newest: Newest | null = null
let restarting = false

export const readyVersion = (): string | null => newest?.next?.Version ?? null

/** Look now and then for as long as the program is open; `ready` is told each time a version has been fetched. */
export function lookForUpdates(ready: (version: string) => void): void {
  if (!app.isPackaged) return
  const mine = (newest = new Newest(() => new UpdateManager(channel.updates), ready))
  void mine.look()
  setInterval(() => void mine.look(), EVERY)
}

/** Close, put the newest version in place and open again. */
export async function restartIntoUpdate(): Promise<void> {
  if (restarting || !newest) return
  restarting = true
  if (await newest.apply(PATIENCE)) app.quit()
  else restarting = false
}
