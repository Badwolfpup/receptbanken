/**
 * Building the cards for the product picker, from saved ingredients and from
 * katalog shelves. Shared by the Frukost builders and the recipe page.
 */

import { unitWord } from './amounts.ts'
import { cardKcal } from './breakfast.ts'
import { shelfIngredient } from './katalog.ts'
import { cutOf, cutsOf, suits } from './meat.ts'
import { isSandwichBread } from './bread.ts'
import { kindPicture, goodsPicture } from './pictures.ts'
import { FOOD_TABLES, type CatalogProduct, type CatalogShelf, type Ingredient, type PantryIngredient, type Recipe } from './schema.ts'
import { SERVING_KINDS, entryFor, shelfHas, shelvesFor, isSorted, sourceKey, sourceOf, type SourceRef } from './servingBase.ts'
import type { PickerOption, PickerTab } from './components/ProductPicker.tsx'
import { entryOfGood, goodFrom, goodOf, goodsHere, slugOfName } from './goods.ts'
import { say, word } from './language.ts'

const today = (): string => new Date().toISOString().slice(0, 10)

const SOURCES = new Set<string | null>(['Livsmedelsverket', ...FOOD_TABLES, 'Morrisons', 'Knuspr', 'Auchan', 'Consum', 'Tigros', 'Open Food Facts'])

/** Where its figures come from; nothing for what is bought in a pack, where the name says it all. */
export function sourceLine(entry: PantryIngredient): string {
  if (isSorted(entry) || entry.fdcDataType === 'Citygross') return ''
  if (entry.fdcDataType === 'Egen') return say('Egen vara')
  return SOURCES.has(entry.fdcDataType) ? entry.fdcDataType! : 'USDA'
}

/** A saved ingredient as a card, priced at `quantity unit`. */
export function savedOption(
  entry: PantryIngredient,
  quantity: number,
  unit: string,
  extra: { per?: string; section?: string; exact?: boolean } = {},
): PickerOption {
  const card = cardKcal(entry, quantity, unit, extra.exact)
  return {
    id: entry.id,
    name: entry.name,
    detail: sourceLine(entry),
    image: goodsPicture(entry),
    kcal: card?.kcal ?? null,
    per: extra.per ?? card?.per ?? '',
    section: extra.section,
    ...(entry.aliases.length > 0 ? { also: entry.aliases.join(' ') } : {}),
    disabled: card ? undefined : say('går inte att räkna i {0}', unitWord(unit)),
  }
}

export const SHELF_PREFIX = 'hylla:'

/** Picker id for a shelf product; parse it back with `parseShelfId`. */
export const shelfOptionId = (shelfId: string, code: string): string => `${SHELF_PREFIX}${shelfId}:${code}`

export function parseShelfId(id: string): { shelf: string; code: string } | null {
  if (!id.startsWith(SHELF_PREFIX)) return null
  const [shelf, code] = id.slice(SHELF_PREFIX.length).split(':')
  return shelf && code ? { shelf, code } : null
}

const GOOD_PREFIX = 'vara:'
/** One of the country's everyday goods (src/goods.ts), which nobody has saved yet, off its picker id. */
export const parseGoodId = (id: string): PantryIngredient | null => {
  const good = id.startsWith(GOOD_PREFIX) ? goodOf(id.slice(GOOD_PREFIX.length)) : undefined
  return good ? entryOfGood(good, slugOfName(good.name)) : null
}

/** A shelf card that, when chosen, first needs the weight of one piece from the user. */
export type ShelfOption = PickerOption & { askPieceGrams?: boolean }

/**
 * Every product on a shelf as a card, priced exactly as it would be once saved
 * (same derivation as the server). `skip` holds Willys ids already shown as
 * saved choices, so a product does not appear twice. A product counted in
 * pieces whose pack does not give a piece weight is still offered, priced per
 * 100 g, and asks for the weight when chosen.
 */
export function shelfOptions(
  shelf: CatalogShelf,
  quantity: number,
  unit: string,
  skip: ReadonlySet<string>,
  {
    per,
    exact = false,
    meatGrams,
  }: {
    per?: string
    exact?: boolean
    /** Price each product at this much meat: meat on the bone is weighed with the bone, so more of it. */
    meatGrams?: number
  } = {},
): ShelfOption[] {
  const out: ShelfOption[] = []
  for (const product of shelf.products) {
    if (skip.has(sourceKey(sourceOf(product.code))) || !product.name) continue
    let kcal: number | null = null
    let cardPer = per ?? ''
    let disabled: string | undefined
    let askPieceGrams = false
    if (!product.per100g) disabled = say('näringsvärde saknas')
    else if (!shelf.ingredient) disabled = say('går inte att välja')
    else {
      const q = meatGrams !== undefined ? Math.round((meatGrams / (product.edibleShare ?? 1)) * 10) / 10 : quantity
      const card = cardKcal(shelfIngredient(shelf, product, today()), q, meatGrams !== undefined ? 'g' : unit, exact)
      if (card) {
        kcal = card.kcal
        cardPer = per ?? card.per
      } else if (unit === 'st') {
        kcal = product.per100g.kcal
        cardPer = say('per 100 g')
        askPieceGrams = true
      } else disabled = say('går inte att räkna i {0}', unitWord(unit))
    }
    out.push({
      id: shelfOptionId(shelf.id, product.code),
      name: product.name,
      detail: '',
      ...(product.aliases ? { also: product.aliases.join(' ') } : {}),
      image: kindPicture(product.kind ?? shelf.kind),
      kcal,
      per: cardPer,
      section: say('Fler i {0}', shelf.name),
      disabled,
      hint: askPieceGrams ? say('styckvikt anges när du väljer') : undefined,
      ...(product.elsewhere ? { elsewhere: product.elsewhere } : {}),
      askPieceGrams,
    })
  }
  // Priced per piece first, then per 100 g, then the ones that cannot be chosen;
  // by kcal within each — the number the user is choosing on.
  const rank = (o: ShelfOption) => (o.disabled ? 2 : o.askPieceGrams ? 1 : 0)
  return out.sort((a, b) => rank(a) - rank(b) || (a.kcal ?? 0) - (b.kcal ?? 0))
}

/** Not sold in the user's store: the picker leaves it out unless asked. */
const awayFrom = (e: PantryIngredient, shelves: readonly CatalogShelf[]): { elsewhere?: string } => {
  const lacks = shelves.find((s) => s.lacks?.ids.includes(e.id))?.lacks
  return lacks ? { elsewhere: lacks.store } : {}
}

/**
 * The ingredients of a category as cards for Frukost, where choosing one also puts it among the choices there: so its id is
 * the shelf's and its own (`promoteFromShelf`). One counted in pieces that has no weight asks for it.
 */
export const onShelf = (shelf: CatalogShelf, quantity: number, unit: string, pantry: readonly PantryIngredient[], { per }: { per?: string } = {}): ShelfOption[] =>
  pantry
    .filter((e) => !e.unlisted && shelfHas(shelf, e))
    .map((e) => {
      const card = savedOption(e, quantity, unit, { ...(per ? { per } : {}), section: shelf.name })
      const ask = card.kcal === null && unit === 'st'
      return {
        ...card,
        id: shelfOptionId(shelf.id, e.id),
        ...awayFrom(e, [shelf]),
        ...(ask ? { kcal: e.per100g.kcal, per: say('per 100 g'), disabled: undefined, hint: say('styckvikt anges när du väljer'), askPieceGrams: true } : {}),
      }
    })
    .sort((a, b) => Number(!!a.askPieceGrams) - Number(!!b.askPieceGrams) || (a.kcal ?? 0) - (b.kcal ?? 0))

// ---------------------------------------------------------------------------
// Replacing the product on a recipe row
// ---------------------------------------------------------------------------

/** The number one chooses on; those without one last. */
const byKcal = (a: ShelfOption, b: ShelfOption): number => (a.kcal ?? Infinity) - (b.kcal ?? Infinity) || a.name.localeCompare(b.name)

/**
 * The picker's cards for a row, priced at the amount on screen: what is there
 * now, saved alternatives on the same shelves, then the rest of the shelves.
 *
 * Grouped shelves (kyckling: Filé, Med ben) come as tabs, and every card is
 * priced at the row's grams of meat (`grams`): choosing keeps the meat and
 * counts it in the new product's unit, since 8 klubbor are not 8 vingar.
 */
export function replacementOptions(
  row: SourceRef,
  quantity: number,
  unit: string,
  pantry: readonly PantryIngredient[],
  shelves: readonly CatalogShelf[],
  grams?: number,
): { options: ShelfOption[]; selected: string | null; tabs?: PickerTab[]; initialTab?: string } {
  const list = shelvesFor(row, pantry, shelves)
  const current = entryFor(row, pantry)
  const onShelves = (entry: PantryIngredient) => list.some((s) => shelfHas(s, entry))
  const tabbed = grams !== undefined && new Set(list.map((s) => s.tab ?? s.name)).size > 1
  const tabOf = (shelf: CatalogShelf | undefined) => (tabbed && shelf ? (shelf.tab ?? shelf.name) : undefined)
  const currentTab = tabOf(current && list.find((s) => shelfHas(s, current)))
  // Between filé and med ben the meat is held, and meat on the bone is weighed with the bone.
  const meat = tabbed ? grams! * (current?.edibleShare ?? 1) : undefined
  const amount = (entry?: PantryIngredient): [number, string] =>
    meat !== undefined ? [Math.round((meat / (entry?.edibleShare ?? 1)) * 10) / 10, 'g'] : [quantity, unit]
  const priced = (entry: PantryIngredient, section: string): ShelfOption => {
    const tab = tabOf(list.find((s) => shelfHas(s, entry)))
    const [q, u] = amount(entry)
    return { ...savedOption(entry, q, u, { exact: true, section }), tab }
  }
  const now = current ? [priced(current, say('I receptet nu'))] : []
  // A stew's meat is not swapped for a steak here: the times of the steps are for one that cooks long.
  const pace = current && cutOf(current.name)?.pace
  const sameWay = (e: PantryIngredient) => !pace || (cutOf(e.name)?.pace ?? pace) === pace
  const saved = pantry
    .filter((e) => e.id !== current?.id && !e.unlisted && onShelves(e) && sameWay(e))
    .map((e) => ({ ...priced(e, list.find((s) => shelfHas(s, e))!.name), ...awayFrom(e, list) }))
    .sort(byKcal)
  const skip = new Set(
    [current, ...pantry.filter(onShelves)].flatMap((e) => (e && isSorted(e) ? [sourceKey(e)] : [])),
  )
  const fromShelves = list.flatMap((s) => {
    const tab = tabOf(s)
    const [q, u] = amount()
    return shelfOptions(s, q, u, skip, { exact: true, meatGrams: meat }).map((o) => ({ ...o, tab }))
  })
  const options = [...now, ...saved, ...fromShelves]
  if (!tabbed) return { options, selected: current?.id ?? null }
  const tabs = [...new Set(list.map((s) => s.tab ?? s.name))].map((t) => ({ id: t, label: t }))
  return { options, selected: current?.id ?? null, tabs, initialTab: currentTab ?? tabs[0]!.id }
}

/**
 * The picker for the meat of a dish that stands another kind (`swapMeat`): a tab each for kyckling,
 * kyckling med ben, fläsk, nöt… with every saved cut and shelf product the steps can be followed with,
 * all priced at the same grams of meat.
 */
export function meatOptions(
  recipe: Pick<Recipe, 'steps' | 'airfryerSteps' | 'moments' | 'swapMeat' | 'language'>,
  row: Ingredient,
  grams: number,
  pantry: readonly PantryIngredient[],
  shelves: readonly CatalogShelf[],
): { options: ShelfOption[]; selected: string | null; tabs: PickerTab[]; initialTab: string } {
  const current = entryFor(row, pantry)
  const meat = grams * (current?.edibleShare ?? 1)
  const fits = (name: string) => {
    const cut = cutOf(name)
    return cut && suits(recipe, cut) ? cut : undefined
  }
  const card = (entry: PantryIngredient, section: string): ShelfOption => ({
    ...savedOption(entry, Math.round((meat / (entry.edibleShare ?? 1)) * 10) / 10, 'g', { exact: true, section }),
    tab: cutOf(entry.name)?.tab,
  })
  const saved = pantry.filter((e) => e.id !== current?.id && !e.unlisted && fits(e.name))
  const skip = new Set([...(current ? [current] : []), ...saved].flatMap((e) => (isSorted(e) ? [sourceKey(e)] : [])))
  const options = [
    ...(current ? [card(current, say('I receptet nu'))] : []),
    ...saved.map((e) => ({ ...card(e, shelves.find((s) => shelfHas(s, e))?.name ?? say('Sparade')), ...awayFrom(e, shelves) })),
    ...shelves.flatMap((s) =>
      s.ingredient
        ? shelfOptions({ ...s, products: s.products.filter((p) => fits(p.name ?? '')) }, 0, 'g', skip, { exact: true, meatGrams: meat }).map((o) => ({ ...o, tab: cutOf(o.name)?.tab }))
        : [],
    ),
  ]
  const tabs = [...new Set(cutsOf('sv').map((c) => c.tab))].filter((t) => options.some((o) => o.tab === t)).map((t) => ({ id: t, label: word(t) }))
  return { options, selected: current?.id ?? null, tabs, initialTab: cutOf(row.name)?.tab ?? tabs[0]?.id ?? '' }
}

/**
 * The picker for a side dish (ris, pasta, potatis): a tab per kind — the row's
 * own ingredient and its alternatives, grouped by the shelf each sits on, so a
 * saved jasminris and the långkornigt one share the Ris tab. The tab the row is
 * on now is priced at the row's amount, since choosing within it keeps the
 * amount; the others per 100 g, since choosing from them keeps the calories
 * and works out a new amount.
 */
export function sideOptions(
  row: SourceRef,
  kinds: readonly PantryIngredient[],
  quantity: number,
  unit: string,
  pantry: readonly PantryIngredient[],
  shelves: readonly CatalogShelf[],
): { tabs: PickerTab[]; options: ShelfOption[]; selected: string | null; currentTab: string } {
  const tabOf = (ref: SourceRef, fallback: PantryIngredient) => {
    const shelf = shelvesFor(ref, pantry, shelves)[0]
    return { id: shelf?.id ?? fallback.id, label: shelf?.tab ?? (shelf?.name ?? fallback.name).split(',')[0]!.trim(), shelf }
  }
  const current = entryFor(row, pantry)
  const currentTab = current ? tabOf(row, current) : null
  const tabs: PickerTab[] = []
  const options: ShelfOption[] = []
  for (const kind of [...kinds, ...(current ? [current] : [])]) {
    const tab = tabOf(kind, kind)
    if (tabs.some((t) => t.id === tab.id)) continue
    tabs.push({ id: tab.id, label: tab.label })
    const here = tab.id === currentTab?.id
    const ref = here ? row : kind
    const [q, u] = here ? [quantity, unit] : [100, 'g']
    const listed = tab.shelf
      ? replacementOptions(ref, q, u, pantry, shelves).options
      : [savedOption(kind, q, u, { exact: true })]
    for (const option of listed) {
      options.push({
        ...option,
        tab: tab.id,
        per: here ? option.per : say('per 100 g'),
        section: here ? option.section : option.section === say('I receptet nu') ? tab.label : option.section,
      })
    }
  }
  return { tabs, options, selected: current?.id ?? null, currentTab: currentTab?.id ?? tabs[0]?.id ?? '' }
}

/** What can be eaten with a dish, by kind: the shelves of each, its own first (the user, 2026-12-29: bread is whatever the shop has baked, and flat bread). */
export const SIDE_KINDS = [
  { id: 'ris', name: say('Ris'), shelves: ['ris'] },
  { id: 'pasta', name: say('Pasta'), shelves: ['pasta'] },
  { id: 'nudlar', name: say('Nudlar'), shelves: ['nudlar'] },
  { id: 'potatis', name: say('Potatis'), shelves: ['potatis'] },
  { id: 'matbrod', name: say('Bröd'), shelves: ['matbrod'] },
] as const
export type SideKind = (typeof SIDE_KINDS)[number]

export const sideKindOf = (entry: PantryIngredient, shelves: readonly CatalogShelf[]): SideKind | undefined =>
  SIDE_KINDS.find((k) => shelves.some((s) => (k.shelves as readonly string[]).includes(s.id) && shelfHas(s, entry)))

/** Bread to a dish is what is baked in the shop and flat bread, not sliced bread out of a bag or crispbread (2026-12-29, the user). */
const besideFood = (shelf: string, bread: Pick<CatalogProduct, 'name' | 'kind'>): boolean => shelf !== 'matbrod' || !isSandwichBread(bread)

/** Everything of one kind to choose from, priced per 100 g: what is saved first, then the shelves. */
export function sideChoices(kind: SideKind, pantry: readonly PantryIngredient[], shelves: readonly CatalogShelf[]): { options: ShelfOption[]; tabs?: PickerTab[] } {
  const mine = kind.shelves.flatMap((id) => shelves.filter((s) => s.id === id)).map((s) => ({ ...s, products: s.products.filter((p) => besideFood(s.id, p)) }))
  const options = mine.flatMap((shelf) => {
    const saved = pantry.filter((e) => !e.unlisted && shelfHas(shelf, e) && besideFood(shelf.id, e))
    const skip = new Set(saved.flatMap((e) => (isSorted(e) ? [sourceKey(e)] : [])))
    return [
      ...saved.map((e): ShelfOption => savedOption(e, 100, 'g', { exact: true, section: shelf.name })).sort(byKcal),
      ...shelfOptions(shelf, 100, 'g', skip, { exact: true }),
      // Outside Sweden a new bank has the country's own to choose from.
      ...goodsHere()
        .filter((g) => g.shelf === shelf.id && besideFood(shelf.id, g) && !pantry.some((p) => p.fdcId === g.source[1] && p.fdcDataType === g.source[0]))
        .map((g): ShelfOption => ({ ...savedOption(entryOfGood(g, slugOfName(g.name)), 100, 'g', { exact: true, section: shelf.name }), id: `${GOOD_PREFIX}${goodFrom(g).good}`, detail: '' })),
    ].map((o) => ({ ...o, per: say('per 100 g'), tab: shelf.id }))
  })
  return mine.length > 1 ? { options, tabs: mine.map((s) => ({ id: s.id, label: s.name })) } : { options }
}

export { sideAtSameKcal, withProduct, withProductSameGrams } from './katalog.ts'
export { SERVING_KINDS, SERVING_SECTION, entryFor, isServingBase, shelvesFor, willysNumber } from './servingBase.ts'

/** The part that holds the toppings chosen from a recipe's `toppings` (senap, räksallad…). */
export const TOPPINGS_SECTION = 'Tillbehör'

/** The saved ingredient standing for each of the kinds, in tab order. */
export const servingEntries = (pantry: readonly PantryIngredient[]): PantryIngredient[] =>
  SERVING_KINDS.flatMap((k) => pantry.filter((p) => p.id === k.entry && p.per100g.kcal > 0))

export { goesLast, lastToBottom, lastWithinSections } from './servingBase.ts'
