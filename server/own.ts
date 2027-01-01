/** The user's own recipes and varor, and recipes read off an address: what server/api.ts answers with. */

import { existsSync, readdirSync, readFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { fetchPage, readPage } from '../scripts/lib/page-recipe.ts'
import { findBySource, INGREDIENT_IMAGE_SUBDIR, loadPantry, pantryPath, savePantryEntry, slugifySwedish } from '../scripts/lib/pantry.ts'
import { loadParts } from '../scripts/lib/parts.ts'
import { AISLES_PATH, CITYGROSS_AISLES_PATH, FRUKOST_PATH, IMAGES_DIR, PLAN_PATH, RECIPES_DIR } from '../scripts/lib/paths.ts'
import { writeAtomic, writeJson } from '../scripts/lib/files.ts'
import { saveWritten } from '../scripts/lib/written.ts'
import { kindPhoto } from '../src/bankFiles.ts'
import { freeRow } from '../src/freeRow.ts'
import { ownEntry, type OwnFood } from '../src/ownFood.ts'
import { plain } from '../src/rough.ts'
import { deriveNutrition, RecipeSchema, scaleToGrams, type PantryIngredient, type Recipe, type RecipeImage } from '../src/schema.ts'
import { overridesFor, resolveGrams } from '../src/units.ts'
import { addressOf, WrittenFormSchema, type LinkResult } from '../src/written.ts'
import type { InShop, ShopLabel } from '../src/shops.ts'
import { changeSettings, readSettings } from './settings.ts'
import { keepPicture, labelIn } from './shops.ts'
import { say } from '../src/language.ts'

/** Something the user can put right, said as it is. */
export class Refused extends Error {}

export async function readAddress(text: string): Promise<LinkResult> {
  const address = addressOf(text)
  if (!address) return { why: say('Det där är ingen webbadress.'), found: {} }
  const source = { name: new URL(address).hostname.replace(/^www\./, ''), url: address }
  let page: { html: string; url: string }
  try {
    page = await fetchPage(address)
  } catch (e) {
    return { why: (e as Error).message, found: { source } }
  }
  // Kept under the address as it was pasted: that is what is compared the next time.
  const { found, why } = readPage(page.html, address)
  if (why) return { why, found }
  const form = WrittenFormSchema.safeParse(found)
  if (!form.success) return { why: say('Programmet kunde inte läsa hela receptet. Det här gick att plocka ut.'), found }
  return { slug: saveWritten(form.data).slug }
}

const today = (): string => new Date().toISOString().slice(0, 10)

const recipes = (): Recipe[] =>
  readdirSync(RECIPES_DIR).filter((f) => f.endsWith('.json')).flatMap((f) => {
    const read = RecipeSchema.safeParse(JSON.parse(readFileSync(join(RECIPES_DIR, f), 'utf8')))
    return read.success ? [read.data] : []
  })

const isRowOf = (entry: PantryIngredient) => (row: { fdcDataType: string | null; fdcId: number | null }) => row.fdcDataType === entry.fdcDataType && row.fdcId === entry.fdcId

/** The recipes with every row of `was` counted anew from `entry`, as it is now. Throws before anything is written when one cannot be. */
function recounted(entry: PantryIngredient, was: PantryIngredient): Recipe[] {
  const mine = isRowOf(was)
  return recipes().flatMap((recipe) => {
    if (!recipe.ingredients.some(mine)) return []
    const ingredients = recipe.ingredients.map((row) => {
      if (!mine(row)) return row
      let counted: { grams: number; note: string }
      try {
        counted = resolveGrams(row.quantity, row.unit, entry.name, entry.portions, overridesFor(entry))
      } catch {
        throw new Refused(say('{0} har {1} i {2}, så vikten för det måste finnas kvar.', recipe.title, entry.name, row.unit))
      }
      return { ...row, name: entry.name, fdcId: entry.fdcId, fdcDataType: entry.fdcDataType, fdcDescription: entry.fdcDescription, per100g: entry.per100g, grams: counted.grams, conversionNote: counted.note, computed: scaleToGrams(entry.per100g, counted.grams) }
    })
    return [{ ...recipe, ingredients, meta: { ...recipe.meta, verified: false, source: 'user-edited' } }]
  })
}

const sameName = (name: string, but?: string): void => {
  const other = loadPantry().find((p) => p.id !== but && plain(p.name) === plain(name))
  if (other) throw new Refused(say('Det finns redan en vara som heter {0}.', other.name))
}

/** What a packet in a shop says, to begin an own vara with. */
export async function readLabel(from: InShop): Promise<ShopLabel> {
  const { product, perVolume } = await labelIn(from).catch(() => {
    throw new Refused(say('Kalorierna för den varan gick inte att hämta. Välj en annan, eller skriv av förpackningen.'))
  })
  const mine = findBySource(product.fdcDataType, product.fdcId)
  if (mine) throw new Refused(say('Den finns redan bland varorna och heter {0}.', mine.name))
  return { ...from, name: product.name, description: product.fdcDescription, kcal: product.per100g.kcal, perVolume }
}

/** One begun from a shop's label keeps it as its source, unless the user has changed the calories. */
export async function addFromShop(food: OwnFood, from: InShop): Promise<PantryIngredient> {
  const { product } = await labelIn(from)
  const { fdcId, fdcDataType, fdcDescription, per100g } = product
  const own = addOwn(food, Math.abs(food.kcal - per100g.kcal) < 0.06 ? { fdcId, fdcDataType, fdcDescription, per100g, fetched: true, notes: product.note } : {})
  const kind = product.picture && (await keepPicture(`foto-${own.shelf ?? 'ovrigt'}-${own.id}`, product.picture))
  return kind ? savePantryEntry({ ...own, kind }) : own
}

export function addOwn(food: OwnFood, source: Partial<PantryIngredient> = {}): PantryIngredient {
  sameName(food.name)
  const pantry = loadPantry()
  const base = slugifySwedish(food.name) || 'egen-vara'
  let id = base
  for (let n = 2; existsSync(pantryPath(id)); n++) id = `${base}-${n}`
  return savePantryEntry({ ...ownEntry(food, id, freeNumber(pantry), today()), ...source })
}

/** A number no one else will have, so a recipe that is shared keeps to its own vara. */
function freeNumber(pantry: readonly PantryIngredient[]): number {
  let number = Math.floor(Date.now() / 1000)
  while (pantry.some((p) => p.fdcDataType === 'Egen' && p.fdcId === number)) number++
  return number
}

export const foodOf = (id: string): PantryIngredient => {
  const entry = loadPantry().find((p) => p.id === id)
  if (!entry) throw new Refused(say('Varan finns inte längre.'))
  return entry
}

const ownOf = (id: string): PantryIngredient => {
  const entry = foodOf(id)
  if (entry.fdcDataType !== 'Egen' && !entry.fetched) throw new Refused(say('{0} är ingen egen vara.', entry.name))
  return entry
}

/** One the program fetched keeps its source as long as the calories are the source's; with the user's own figure it is the user's own. */
function fetchedAs(food: OwnFood, before: PantryIngredient): PantryIngredient {
  const { fdcId, fdcDataType, fdcDescription, per100g } = before
  const mine = fdcDataType === 'Egen'
  const entry: PantryIngredient = mine || Math.abs(food.kcal - per100g.kcal) >= 0.06
    ? ownEntry(food, before.id, mine ? fdcId : freeNumber(loadPantry()), today(), before)
    : { ...ownEntry(food, before.id, fdcId, today(), before), fdcDataType, fdcDescription, per100g }
  const weighs = (unit: string) => {
    try {
      return resolveGrams(1, unit, entry.name, entry.portions, overridesFor(entry)).grams > 0
    } catch {
      return false
    }
  }
  // What it could be measured in it still can: the form shows only what is said on the vara itself.
  return { ...entry, units: [...new Set([...before.units, ...entry.units])].filter(weighs), defaultQuantity: before.defaultQuantity }
}

/** Changed, and every recipe with it counted anew: a figure that was wrong was wrong there too. */
export function changeOwn(id: string, food: OwnFood, store: (recipe: Recipe) => void): { ingredient: PantryIngredient; recipes: number } {
  const before = ownOf(id)
  sameName(food.name, id)
  const entry = before.fetched ? fetchedAs(food, before) : ownEntry(food, id, before.fdcId, today(), before)
  const changed = recounted(entry, before)
  const saved = savePantryEntry(entry)
  changed.forEach(store)
  return { ingredient: saved, recipes: changed.length }
}

const dropPicture = (entry: PantryIngredient): void => {
  const path = entry.image ? join(IMAGES_DIR, entry.image.file) : null
  if (path && existsSync(path)) unlinkSync(path)
}

const USERS = { source: 'user', photographer: null, photographerUrl: null, sourceUrl: null } as const

/** A picture of its own for any vara, the user's or one found (server/photos.ts). A new name each time, so no page or phone shows the old one. */
export function pictureFood(id: string, bytes: Buffer, extension: string, credit: Omit<RecipeImage, 'file' | 'alt'> = USERS): PantryIngredient {
  const entry = foodOf(id)
  const file = `${INGREDIENT_IMAGE_SUBDIR}/${id}-${Date.now().toString(36)}${extension}`
  writeAtomic(join(IMAGES_DIR, file), bytes)
  const saved = savePantryEntry({ ...entry, image: { file, alt: entry.name, ...credit } })
  dropPicture(entry)
  return saved
}

/** Back to its category's picture, or none. */
export function unpictureFood(id: string): PantryIngredient {
  const entry = foodOf(id)
  const saved = savePantryEntry({ ...entry, image: null })
  dropPicture(entry)
  return saved
}

/** One the program fetched, not wanted after all: the recipes keep it by its name alone, and it goes. */
export function dropFetched(id: string, store: (recipe: Recipe) => void): string[] {
  const entry = ownOf(id)
  if (!entry.fetched) throw new Refused(say('{0} är inte hämtad av programmet.', entry.name))
  const mine = isRowOf(entry)
  const changed = recipes().flatMap((recipe) => {
    if (!recipe.ingredients.some(mine) && !recipe.choices?.some((c) => c.options.some((o) => o.pantryId === id))) return []
    const ingredients = recipe.ingredients.map((row) => (mine(row) ? freeRow(row, row.section) : row))
    const choices = recipe.choices?.map((c) => ({ ...c, options: c.options.map((o) => (o.pantryId === id ? { ...o, pantryId: null } : o)) }))
    return [{ ...recipe, ingredients, nutrition: deriveNutrition(ingredients, recipe.servings), ...(choices ? { choices } : {}) }]
  })
  changed.forEach(store)
  removeOwn(id)
  return changed.map((r) => r.id)
}

/** Only one that nothing uses; otherwise what does is named. */
export function removeOwn(id: string): void {
  const entry = ownOf(id)
  const mine = isRowOf(entry)
  const users = [
    ...recipes().filter((r) => r.ingredients.some(mine) || r.toppings.some((t) => t.pantryId === id)).map((r) => r.title),
    ...[...loadParts('marinade'), ...loadParts('sauce')].filter((p) => p.ingredients.some((row) => row.pantryId === id)).map((p) => p.name),
    ...([[FRUKOST_PATH, say('Frukost')], [PLAN_PATH, say('Veckan')]] as const).filter(([path]) => existsSync(path) && readFileSync(path, 'utf8').includes(`"${id}"`)).map(([, name]) => name),
  ]
  if (users.length > 0) throw new Refused(say('{0} används i {1}{2}. Byt vara där först.', entry.name, users.slice(0, 3).join(', '), users.length > 3 ? say(' och {0} till', users.length - 3) : ''))
  unlinkSync(pantryPath(id))
  dropPicture(entry)
  const photo = entry.kind === `foto-${entry.shelf}-${id}` ? join(IMAGES_DIR, kindPhoto(entry.kind)!) : null
  if (entry.fetched && photo && existsSync(photo)) unlinkSync(photo)
  for (const path of [AISLES_PATH, CITYGROSS_AISLES_PATH]) {
    const aisles = existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as { byIngredient: Record<string, string> }) : null
    if (!aisles?.byIngredient[id]) continue
    delete aisles.byIngredient[id]
    writeJson(path, aisles)
  }
  const { words } = readSettings()
  if (Object.values(words).some((w) => w.id === id)) changeSettings({ words: Object.fromEntries(Object.entries(words).filter(([, w]) => w.id !== id)) })
}
