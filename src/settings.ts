/**
 * What the user has settled in Inställningar. The schema is shared with the server; the rest is one
 * copy for the pages, read before the first of them is drawn.
 */

import { useSyncExternalStore } from 'react'
import { onOutside } from './outside.ts'
import { SettingsSchema, type Settings } from './settingsSchema.ts'
import { languagesOn } from './languagesOn.ts'
import { guessLanguage, keepLanguage, language, languageIsKept, say, type Language } from './language.ts'

let settings: Settings = SettingsSchema.parse({ schemaVersion: 1 })
let read = false
/** A new bank whose first page is not answered yet. */
let first = false
const listeners = new Set<() => void>()

/**
 * The page speaks the bank's language: with another one it is read again from the start, since its texts are
 * settled as it is read (src/language.ts). A new bank has none until the first page is answered: there it is the
 * computer's or the phone's own.
 */
async function follow(): Promise<void> {
  if (first && languageIsKept() && languagesOn) return
  const wanted = !languagesOn ? 'sv' : first ? guessLanguage(navigator.languages) : settings.language
  const same = wanted === language()
  if (!same || !languageIsKept()) keepLanguage(wanted)
  if (!same) await readAgain()
}

async function readAgain(): Promise<void> {
  // Where nothing is remembered it would be read again for ever.
  if (!languageIsKept()) return
  window.location.reload()
  await new Promise(() => undefined)
}

export async function changeLanguage(next: Language): Promise<void> {
  if (next === language()) return
  if (!first) return saveSettings({ language: next })
  keepLanguage(next)
  await readAgain()
}

async function call(method: 'GET' | 'PUT', body?: unknown): Promise<void> {
  const response = await fetch('/api/installningar', { method, body: body === undefined ? undefined : JSON.stringify(body) })
  const answer = (await response.json()) as { settings?: unknown; first?: boolean; error?: string }
  if (!response.ok) throw new Error(answer.error ?? say('Fel {0}', response.status))
  settings = SettingsSchema.parse(answer.settings)
  read = true
  if (method === 'GET') first = answer.first === true
  await follow()
  listeners.forEach((l) => l())
}

export const loadSettings = (): Promise<void> => call('GET').catch(() => undefined)
export const saveSettings = (change: Partial<Pick<Settings, 'language' | 'portions' | 'band' | 'ai' | 'words'>>): Promise<void> => call('PUT', change)

export async function getStarted(): Promise<void> {
  await saveSettings({ language: language() })
  const response = await fetch('/api/borja', { method: 'POST' })
  if (!response.ok) throw new Error(((await response.json()) as { error?: string }).error ?? say('Fel {0}', response.status))
}

onOutside((paths) => (!paths || paths.includes('data/installningar.json')) && read && void loadSettings())

export const isFirstTime = (): boolean => first
export const currentSettings = (): Settings => settings
/** How many a dish is cooked for until something else is chosen; what is baked is made by the batch. */
export const usualPortions = (recipe?: { makes?: unknown; servings: number; batch?: number }): number => (recipe?.makes ? (recipe.batch ?? recipe.servings) : settings.portions)

export const useSettings = (): Settings =>
  useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }, currentSettings)
