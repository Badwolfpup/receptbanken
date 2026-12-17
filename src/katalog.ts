/**
 * Turning a shelf product into a saved ingredient.
 *
 * Shared by the app (to price a shelf product in the picker before anyone has
 * chosen it) and the server (to save it when someone does), so the kcal on the
 * card is exactly the kcal the saved ingredient will give.
 *
 * Everything decided here is decided automatically: the units come from the
 * shelf, the density from the table in units.ts, the piece weight from the pack
 * size. The notes say so, because a saved ingredient is otherwise a considered
 * judgement and this one has not been looked at.
 */

import { overridesFor, resolveGrams, tableDensity } from './units.ts'
import { formatKcal } from './format.ts'
import {
  SCHEMA_VERSION,
  scaleToGrams,
  type CatalogProduct,
  type CatalogShelf,
  type Ingredient,
  type PantryIngredient,
} from './schema.ts'

export const AUTO_NOTE = 'automatiskt från hyllan, ej kontrollerat'

const numeric = (code: string): number => Number(code.replace(/_[A-Z]+$/, ''))

/**
 * Pieces and total weight read off the pack: "Polarråg 25-pack" + "800g" is
 * 25 pieces in 800 g ("8p", "5-skivor" likewise); "4x70g" and "4p/125g" are four of 70 g and 125 g each.
 * Null unless both a count and a weight are there.
 */
export function piecesInPack(name: string, size: string): { count: number; packGrams: number } | null {
  const grams = (value: string, unit: string) => Number(value.replace(',', '.')) * (unit.toLowerCase() === 'kg' ? 1000 : 1)
  const multi = /(\d+)\s*(?:x|p\s*\/)\s*(\d+(?:[,.]\d+)?)\s*(kg|g)\b/i.exec(size)
  if (multi) return { count: Number(multi[1]), packGrams: Number(multi[1]) * grams(multi[2]!, multi[3]!) }
  const count = /(\d+)\s*-?\s*(?:pack|st|p|skivor|kakor|bitar)\b/i.exec(`${name} ${size}`)
  const weight = /(\d+(?:[,.]\d+)?)\s*(kg|g)\b/i.exec(size)
  if (!count || !weight || Number(count[1]) === 0) return null
  return { count: Number(count[1]), packGrams: grams(weight[1]!, weight[2]!) }
}

/**
 * The saved ingredient a shelf product would become. `id` is a placeholder —
 * the server picks a free slug. Throws if the product has not been fetched.
 */
export function shelfIngredient(
  shelf: CatalogShelf,
  product: CatalogProduct,
  today: string,
  /** Piece weight the user typed in, for a pack that does not say. Wins over everything. */
  givenPieceGrams?: number,
): PantryIngredient {
  const spec = shelf.ingredient
  if (!spec) throw new Error(`Hyllan "${shelf.name}" säger inte hur en produkt blir en ingrediens.`)
  if (!product.name || !product.per100g) {
    throw new Error(`${product.code} saknar näringsvärden — kör katalog.ts bygg ${shelf.id}.`)
  }
  const name = product.name
  const description = [product.brand, product.name, product.size].filter(Boolean).join(' ')

  const units = [...spec.units]
  let density: number | null = null
  let densityNote = ''
  if (units.some((u) => ['dl', 'msk', 'tsk', 'krm', 'ml', 'cl', 'l'].includes(u))) {
    const found = tableDensity(name) ?? tableDensity(shelf.name)
    if (found) {
      density = found.density
      densityNote = `Täthetstabellen ("${found.key}"), ${AUTO_NOTE}.`
    } else if (spec.density) {
      density = spec.density
      densityNote = `${spec.densityNote ?? 'Hyllans täthet.'} ${AUTO_NOTE}.`
    }
  }

  let pieceGrams: number | null = null
  let pieceGramsNote = ''
  if (units.includes('st')) {
    const pack = piecesInPack(name, product.size ?? '')
    if (givenPieceGrams) {
      pieceGrams = givenPieceGrams
      pieceGramsNote = `${String(givenPieceGrams).replace('.', ',')} g per styck, angivet i appen när produkten valdes.`
    } else if (product.pieceGrams) {
      pieceGrams = product.pieceGrams
      pieceGramsNote = product.pieceGramsNote ?? 'Hyllans styckvikt.'
    } else if (pack) {
      pieceGrams = Math.round((pack.packGrams / pack.count) * 10) / 10
      pieceGramsNote = `${pack.packGrams} g / ${pack.count} st ur förpackningen, ${AUTO_NOTE}.`
    } else if (product.portionGrams) {
      pieceGrams = product.portionGrams
      pieceGramsNote = `Etikettens portion (${String(product.portionGrams).replace('.', ',')} g), ${AUTO_NOTE}.`
    }
  }

  // A unit that cannot resolve is dropped rather than offered.
  const resolvable = units.filter((u) =>
    u === 'st' ? pieceGrams !== null : ['dl', 'msk', 'tsk', 'krm', 'ml', 'cl', 'l'].includes(u) ? density !== null : true,
  )

  // Meat on the bone: counted by the weight as bought, so the label (per 100 g eaten) is scaled by the eaten share.
  const share = product.edibleShare
  const per100g = share ? scaleToGrams(product.per100g, share * 100) : product.per100g
  const shareNote = share
    ? ` Räknas på vikten med ben: etiketten ${formatKcal(product.per100g.kcal)} kcal/100 g ätbart × ${Math.round(share * 100)} % ätbart = ${formatKcal(per100g.kcal)} kcal/100 g (${product.edibleShareNote ?? 'hyllans ätbara andel'}).`
    : ''

  return {
    schemaVersion: SCHEMA_VERSION,
    id: 'ny-produkt',
    name,
    aliases: [],
    category: spec.category,
    fdcId: numeric(product.code),
    fdcDataType: 'Willys',
    fdcDescription: description,
    per100g,
    portions: [],
    units: resolvable.length ? resolvable : ['g'],
    defaultQuantity: spec.defaultQuantity,
    pieceGrams,
    pieceGramsNote,
    density,
    densityNote,
    image: null,
    notes: `Sparad från hyllan "${shelf.name}" ${today}.${shareNote}`,
    ...(share ? { edibleShare: share } : {}),
    ...(product.titleName ? { titleName: product.titleName } : {}),
    resolvedAt: product.fetchedAt ?? today,
  }
}

/**
 * A recipe row with its product replaced from another tab of a shelf group
 * (kycklingfilé for klubbor): the same grams of meat, counted in the new
 * product's first unit — whole or half pieces when it is counted in pieces.
 * Meat on the bone is weighed with the bone, so the meat is the row's grams times
 * its eaten share (`fromShare`), and the new weight that meat over the new share.
 */
export function withProductSameGrams(row: Ingredient, entry: PantryIngredient, fromShare = 1): Ingredient | null {
  const overrides = overridesFor(entry)
  const target = (row.grams * fromShare) / (entry.edibleShare ?? 1)
  for (const unit of entry.units) {
    try {
      const perUnit = resolveGrams(1, unit, entry.name, entry.portions, overrides).grams
      const exact = target / perUnit
      const quantity = unit === 'st' ? Math.max(0.5, Math.round(exact * 2) / 2) : Math.round(exact * 10) / 10
      const changed = withProduct({ ...row, quantity, unit }, entry)
      if (changed) return changed
    } catch {
      continue
    }
  }
  return null
}

/**
 * A side dish swapped for another kind at equal calories (ris → potatis): the new
 * amount is what carries `kcal` in the entry's own first unit (dl for rice, g for
 * potatoes). `written` is the row as the recipe has it, offered back as an
 * alternative. Null if the entry has no calories or cannot be counted in its unit.
 * Shared by the recipe page and the phone app, so both swap alike.
 */
export function sideAtSameKcal(
  written: Ingredient,
  writtenId: string | undefined,
  kcal: number,
  entry: PantryIngredient,
): Ingredient | null {
  if (entry.per100g.kcal <= 0) return null
  const grams = (kcal / entry.per100g.kcal) * 100
  const unit = entry.units[0] ?? 'g'
  const overrides = overridesFor(entry)
  let quantity: number
  let resolved: { grams: number; note: string }
  try {
    const perUnit = resolveGrams(1, unit, entry.name, entry.portions, overrides).grams
    quantity = Math.max(0.1, Math.round((grams / perUnit) * 10) / 10)
    resolved = resolveGrams(quantity, unit, entry.name, entry.portions, overrides)
  } catch {
    return null
  }
  return {
    name: entry.name,
    quantity,
    unit,
    grams: resolved.grams,
    conversionNote: `bytt från ${written.name} (${formatKcal(kcal)} kcal); ${resolved.note}`,
    fdcId: entry.fdcId,
    fdcDataType: entry.fdcDataType,
    fdcDescription: entry.fdcDescription,
    per100g: entry.per100g,
    computed: scaleToGrams(entry.per100g, resolved.grams),
    optional: written.optional,
    alternatives: [
      ...(writtenId && writtenId !== entry.id ? [writtenId] : []),
      ...written.alternatives.filter((id) => id !== entry.id),
    ],
    ...(written.section ? { section: written.section } : {}),
  }
}

/**
 * A recipe row with its product replaced: same amount, same unit, the new
 * product's grams and label. Not the side-dish swap, which holds the calories
 * and changes the amount. Null if the new product cannot be counted in the unit.
 */
export function withProduct(row: Ingredient, entry: PantryIngredient): Ingredient | null {
  let resolved: { grams: number; note: string }
  try {
    resolved = resolveGrams(row.quantity, row.unit, entry.name, entry.portions, overridesFor(entry))
  } catch {
    return null
  }
  // A share of nötfärs belongs to Köttfärs only; Köttfärs itself starts at its saved 50/50.
  const { beefPercent: _, ...rest } = row
  return {
    ...rest,
    ...(entry.blend ? { beefPercent: 50 } : {}),
    name: entry.name,
    grams: resolved.grams,
    conversionNote: `${resolved.note}; bytt från ${row.name}`,
    fdcId: entry.fdcId,
    fdcDataType: entry.fdcDataType,
    fdcDescription: entry.fdcDescription,
    per100g: entry.per100g,
    computed: scaleToGrams(entry.per100g, resolved.grams),
  }
}
