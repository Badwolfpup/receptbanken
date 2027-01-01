/**
 * The user's API key, for the trials of the AI work (2026-12-30). Windows encrypts it for this
 * account (DPAPI, what Electron's safeStorage uses too), and the file lies outside the project, so it
 * is in no backup, sync or commit. It is typed in on the trial page (sida.ts), never in a chat, and
 * nothing prints it.
 */

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const DIR = join(homedir(), '.receptbanken-ai')
const FILE = join(DIR, 'nyckel.dpapi')

/** The text goes in and out over stdin and stdout, so it is never on a command line. */
function windows(what: 'Protect' | 'Unprotect', input: string): string {
  const read = '[Console]::In.ReadToEnd().Trim()'
  const make = (bytes: string) => `[Security.Cryptography.ProtectedData]::${what}(${bytes}, $null, 'CurrentUser')`
  const script =
    'Add-Type -AssemblyName System.Security; ' +
    (what === 'Protect'
      ? `[Console]::Out.Write([Convert]::ToBase64String(${make(`[Text.Encoding]::UTF8.GetBytes(${read})`)}))`
      : `[Console]::Out.Write([Text.Encoding]::UTF8.GetString(${make(`[Convert]::FromBase64String(${read})`)}))`)
  const run = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    input,
    encoding: 'utf8',
    windowsHide: true,
  })
  if (run.status !== 0 || !run.stdout) throw new Error('Windows kunde inte kryptera eller öppna nyckeln.')
  return run.stdout
}

export const hasKey = (): boolean => existsSync(FILE)

export function saveKey(key: string): void {
  mkdirSync(DIR, { recursive: true })
  writeFileSync(FILE, windows('Protect', key))
}

export function readKey(): string {
  if (!hasKey()) throw new Error('Ingen nyckel än: klistra in den på provsidan (npx tsx scripts/ai/sida.ts).')
  return windows('Unprotect', readFileSync(FILE, 'utf8'))
}

export const removeKey = (): void => rmSync(FILE, { force: true })
