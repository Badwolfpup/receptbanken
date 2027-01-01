/**
 * Katalog shelves on disk, and promoting a shelf product to a saved ingredient.
 *
 * Promotion is what the product picker calls when someone chooses a product
 * that is not saved yet. It needs no network: the shelf already holds the
 * label, fetched by `scripts/katalog.ts bygg`.
 */

import { say, shownNumber, word } from '../../src/language.ts'
import { sourceOf, isProduct } from '../../src/servingBase.ts'
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { AISLES_PATH, FRUKOST_PATH, KATALOG_DIR } from './paths.ts'
import { findBySource, loadPantry, pantryPath, savePantryEntry, slugifySwedish } from './pantry.ts'
import { shelfIngredient } from '../../src/katalog.ts'
import { overridesFor, resolveGrams } from '../../src/units.ts'
import {
  AislesSchema,
  BreakfastConfigSchema,
  CatalogShelfSchema,
  type BreakfastConfig,
  type BreakfastItem,
  type CatalogShelf,
  type ShelfLink,
  type PantryIngredient,
} from '../../src/schema.ts'

const today = (): string => new Date().toISOString().slice(0, 10)

export const shelfPath = (id: string) => join(KATALOG_DIR, `${id}.json`)

export function loadShelf(id: string): CatalogShelf {
  if (!existsSync(shelfPath(id))) throw new Error(`Ingen hylla data/katalog/${id}.json`)
  return CatalogShelfSchema.parse(JSON.parse(readFileSync(shelfPath(id), 'utf8')))
}

export function loadShelves(): CatalogShelf[] {
  if (!existsSync(KATALOG_DIR)) return []
  return readdirSync(KATALOG_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => loadShelf(f.replace(/\.json$/, '')))
}

/** A slug not taken by another ingredient: the name, then with a number. */
function freeSlug(name: string): string {
  const slug = slugifySwedish(name)
  if (!existsSync(pantryPath(slug))) return slug
  for (let n = 2; ; n++) if (!existsSync(pantryPath(`${slug}-${n}`))) return `${slug}-${n}`
}

/**
 * Save a shelf product as an ingredient, or return the one already saved for
 * the same Willys product — two entries for one product fail validation.
 */
export function promoteFromShelf(
  shelfId: string,
  code: string,
  options: { pieceGrams?: number } = {},
): { entry: PantryIngredient; created: boolean } {
  const shelf = loadShelf(shelfId)
  // An ingredient already, named by its id: all there is in the user's own bank.
  const saved = existsSync(pantryPath(code)) ? loadPantry().find((p) => p.id === code) : undefined
  const source = saved ?? sourceOf(code)
  const product = shelf.products.find((p) => isProduct(p.code, source))
  if (!product && !saved) throw new Error(say('Varan {0} finns inte på hyllan {1}.', code, shelf.name))

  const existing = saved ?? findBySource(source.fdcDataType, source.fdcId!)
  if (existing) {
    // Saved before without a piece weight (from a recipe, say): a weight the
    // user has just typed in is new information, so record it.
    if (options.pieceGrams && existing.pieceGrams === null) {
      const entry = savePantryEntry({
        ...existing,
        units: existing.units.includes('st') ? existing.units : ['st', ...existing.units],
        pieceGrams: options.pieceGrams,
        pieceGramsNote: say('{0} g per styck, angivet i appen när produkten valdes.', shownNumber(options.pieceGrams)),
      })
      return { entry, created: false }
    }
    return { entry: existing, created: false }
  }

  const draft = shelfIngredient(shelf, product!, today(), options.pieceGrams)
  const slug = freeSlug(draft.name)

  const entry = savePantryEntry({ ...draft, id: slug })
  keepShelfAisle(shelfId, entry)
  return { entry, created: true }
}

/**
 * A shelf with its own aisle (frysta grönsaker in Frysdisken) whose products save under a
 * category that places them elsewhere (grönsaker → Frukt och grönt): the new ingredient gets
 * the shelf's aisle in data/gangar.json `byIngredient`, as CLAUDE.md asks for a new ingredient.
 */
export function keepShelfAisle(shelfId: string, entry: PantryIngredient): void {
  if (!existsSync(AISLES_PATH)) return
  const aisles = AislesSchema.parse(JSON.parse(readFileSync(AISLES_PATH, 'utf8')))
  const aisle = aisles.byShelf[shelfId]
  if (!aisle || aisles.byIngredient[entry.id] || aisles.byCategory[entry.category] === aisle) return
  const next = { ...aisles, byIngredient: { ...aisles.byIngredient, [entry.id]: aisle } }
  writeFileSync(`${AISLES_PATH}.tmp`, `${JSON.stringify(next, null, 2)}\n`)
  renameSync(`${AISLES_PATH}.tmp`, AISLES_PATH)
}

export const JARS = ['overnightOats', 'chiapudding', 'filYoghurt', 'smoothie'] as const
const JAR_PARTS = ['liquids', 'mixins', 'toppings'] as const

export const SLOTS = [
  'smorgas.breads',
  'smorgas.toppings',
  ...JARS.flatMap((jar) => JAR_PARTS.map((part) => `${jar}.${part}` as const)),
] as const
export type Slot = (typeof SLOTS)[number]

export function readFrukost(): BreakfastConfig {
  return BreakfastConfigSchema.parse(JSON.parse(readFileSync(FRUKOST_PATH, 'utf8')))
}

function slotLists(config: BreakfastConfig, slot: Slot): { items: BreakfastItem[]; links: ShelfLink[] } {
  if (slot === 'smorgas.breads') return { items: config.smorgas.breads, links: config.smorgas.shelves.breads }
  if (slot === 'smorgas.toppings') return { items: config.smorgas.toppings, links: config.smorgas.shelves.toppings }
  const [jar, part] = slot.split('.') as [(typeof JARS)[number], (typeof JAR_PARTS)[number]]
  return { items: config[jar][part], links: config[jar].shelves[part] }
}

/** Every item list in frukost.json, for checks and renames. */
export function allFrukostLists(config: BreakfastConfig): BreakfastItem[][] {
  const { smorgas } = config
  return [
    [smorgas.spread],
    smorgas.breads,
    smorgas.toppings,
    ...JARS.flatMap((jar) => [config[jar].base, config[jar].liquids, config[jar].mixins, config[jar].toppings]),
    config.grot.grains,
    [config.grot.salt],
    config.grot.toppings,
    [config.agg.egg, config.agg.fried.fat, config.agg.fried.milk],
    config.agg.boiled.toppings,
    config.agg.fried.fillings,
  ]
}

/** Every shelf link in frukost.json. */
export function allFrukostLinks(config: BreakfastConfig): ShelfLink[] {
  return [
    ...config.smorgas.shelves.breads,
    ...config.smorgas.shelves.toppings,
    ...JARS.flatMap((jar) => JAR_PARTS.flatMap((part) => config[jar].shelves[part])),
  ]
}

/** Pretty-print, but keep each item on one line as the hand-written file does. */
export function formatFrukost(config: BreakfastConfig): string {
  const inline = (o: Record<string, unknown>) =>
    `{ ${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`
  const item = /\{\n\s+"(?:pantryId|shelf)"[^{}]*?\n\s*\}/g
  return `${JSON.stringify(config, null, 2).replace(item, (m) => inline(JSON.parse(m)))}\n`
}

/**
 * Append a saved ingredient to a builder slot, with the amount the slot's
 * shelf link prescribes. A no-op if it is already there.
 */
/** The slot's link to a shelf; throws if the shelf is not offered there. Check before saving anything. */
export function slotLink(slot: Slot, shelfId: string): ShelfLink {
  const link = slotLists(readFrukost(), slot).links.find((l) => l.shelf === shelfId)
  if (!link) throw new Error(say('Hyllan {0} är inte kopplad till {1} i frukost.json.', shelfId, slot))
  return link
}

export function addToSlot(slot: Slot, shelfId: string, entry: PantryIngredient): BreakfastConfig {
  const config = readFrukost()
  const { items } = slotLists(config, slot)
  const link = slotLink(slot, shelfId)
  if (items.some((i) => i.pantryId === entry.id)) return config
  // An entry saved earlier may not count in this slot's unit (no piece weight);
  // refuse here rather than write a line validate would reject.
  try {
    resolveGrams(link.quantity, link.unit, entry.name, entry.portions, overridesFor(entry))
  } catch {
    throw new Error(say('{0} går inte att räkna i {1}. Ange en styckvikt när du väljer den.', entry.name, word(link.unit)))
  }
  items.push({ pantryId: entry.id, quantity: link.quantity, unit: link.unit, note: link.note })
  const valid = BreakfastConfigSchema.parse(config)
  const temp = `${FRUKOST_PATH}.tmp`
  writeFileSync(temp, formatFrukost(valid))
  renameSync(temp, FRUKOST_PATH)
  return valid
}

/**
 * Write a whole frukost.json sent by the app ("Spara" after changing amounts).
 * Every item must name a saved ingredient whose unit resolves — the same
 * promise `npm run validate` makes — or nothing is written.
 */
export function saveFrukost(input: unknown, pantry: readonly PantryIngredient[]): BreakfastConfig {
  const config = BreakfastConfigSchema.parse(input)
  const byId = new Map(pantry.map((p) => [p.id, p]))
  for (const item of allFrukostLists(config).flat()) {
    const entry = byId.get(item.pantryId)
    if (!entry) throw new Error(say('"{0}" finns inte bland ingredienserna.', item.pantryId))
    try {
      resolveGrams(item.quantity, item.unit, entry.name, entry.portions, overridesFor(entry))
    } catch {
      throw new Error(say('{0} går inte att räkna i {1}.', entry.name, word(item.unit)))
    }
  }
  const temp = `${FRUKOST_PATH}.tmp`
  writeFileSync(temp, formatFrukost(config))
  renameSync(temp, FRUKOST_PATH)
  return config
}

/**
 * Point every frukost.json item at another saved ingredient (a product
 * replaced everywhere). Items whose unit the new product cannot count in are
 * left alone. Returns how many changed.
 */
export function replaceInFrukost(oldId: string, entry: PantryIngredient): number {
  const config = readFrukost()
  const lists = allFrukostLists(config)
  let changed = 0
  for (const list of lists) {
    for (const item of list) {
      if (item.pantryId !== oldId || list.some((i) => i.pantryId === entry.id)) continue
      try {
        resolveGrams(item.quantity, item.unit, entry.name, entry.portions, overridesFor(entry))
      } catch {
        continue
      }
      item.pantryId = entry.id
      changed += 1
    }
  }
  if (changed) {
    const temp = `${FRUKOST_PATH}.tmp`
    writeFileSync(temp, formatFrukost(BreakfastConfigSchema.parse(config)))
    renameSync(temp, FRUKOST_PATH)
  }
  return changed
}
