import { existsSync, readdirSync } from 'node:fs'
import { readText, writeJson } from '../scripts/lib/files.ts'
import { RECIPES_DIR, SETTINGS_PATH } from '../scripts/lib/paths.ts'
import { SettingsSchema, type Settings } from '../src/settingsSchema.ts'

const hasRecipes = () => existsSync(RECIPES_DIR) && readdirSync(RECIPES_DIR).some((f) => f.endsWith('.json'))

/** A new bank has no goal and no AI until its owner says so on the first page. */
export const readSettings = (): Settings =>
  SettingsSchema.parse(
    existsSync(SETTINGS_PATH) ? JSON.parse(readText(SETTINGS_PATH)) : { schemaVersion: 1, ...(hasRecipes() ? {} : { band: null, ai: null }) },
  )

export const isFirstTime = (): boolean => !hasRecipes() && !readSettings().begun

/**
 * Settings nobody has touched stand in no file, and a phone that has guessed its own at its first page would
 * then be the only one to have any: they are written down before the two are compared.
 */
export function keepSettings(): void {
  if (!existsSync(SETTINGS_PATH) && hasRecipes()) writeJson(SETTINGS_PATH, readSettings())
}

export function changeSettings(change: Partial<Settings>): Settings {
  const settings = SettingsSchema.parse({ ...readSettings(), ...change })
  writeJson(SETTINGS_PATH, settings)
  return settings
}
