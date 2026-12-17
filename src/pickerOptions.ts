/**
 * Building the cards for the product picker, from saved ingredients and from
 * katalog shelves. Shared by the Frukost builders and the recipe page.
 */

import { ingredientImage, imageSrc } from './api.ts'
import { cardKcal } from './breakfast.ts'
import { shelfIngredient } from './katalog.ts'
import type { CatalogProduct, CatalogShelf, PantryIngredient } from './schema.ts'
import type { PickerOption, PickerTab } from './components/ProductPicker.tsx'

/** The numeric part of a Willys code, which is what a saved ingredient stores in fdcId. */
export const willysNumber = (code: string): number => Number(code.replace(/_[A-Z]+$/, ''))
const numeric = willysNumber
const today = (): string => new Date().toISOString().slice(0, 10)

/** Our shelf labels as filter chips: string values as themselves, true flags by name. */
export function labelTags(labels: Readonly<Record<string, string | number | boolean>>, brand?: string): string[] {
  const tags: string[] = []
  for (const [key, value] of Object.entries(labels)) {
    if (typeof value === 'string' && value !== 'okänd' && value !== 'vanlig') tags.push(...value.split(' '))
    else if (value === true) tags.push(key)
  }
  if (brand) tags.push(brand)
  return tags
}

/** The shelf product a saved Willys ingredient is, if any shelf carries it. */
export function shelfProductFor(entry: PantryIngredient, shelves: readonly CatalogShelf[]): CatalogProduct | undefined {
  if (entry.fdcDataType !== 'Willys') return undefined
  for (const shelf of shelves) {
    const product = shelf.products.find((p) => numeric(p.code) === entry.fdcId)
    if (product) return product
  }
  return undefined
}

/** Shelf labels for a saved Willys ingredient, if any shelf carries the same product. */
export function savedTags(entry: PantryIngredient, shelves: readonly CatalogShelf[]): string[] {
  const product = shelfProductFor(entry, shelves)
  return product ? labelTags(product.labels, product.brand) : []
}

const kronor = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** "19,90 kr · 39,80 kr/kg" for a piece, "119,00 kr/kg" for a product sold by weight. */
export function priceOf(product: CatalogProduct | undefined): PickerOption['price'] {
  const p = product?.price
  if (!p) return undefined
  const value = `${kronor.format(p.value)} kr`
  const text = p.unit === 'kr/kg' ? `${value}/kg` : p.compare ? `${value} · ${p.compare}` : value
  return { text, date: product?.fetchedAt }
}

/** Hover text for a table ingredient wearing a Willys packshot ("Exempel: …"), so it is not read as a product choice. */
export const imageTitle = (entry: PantryIngredient | undefined): string | undefined =>
  entry?.image?.alt.startsWith('Exempel') ? 'Exempelbild' : undefined

/** "Garant Naturell Yoghurt 1 kg" for a Willys product, the table's name otherwise. */
export function sourceLine(entry: PantryIngredient): string {
  if (entry.fdcDataType === 'Willys') return entry.fdcDescription
  return entry.fdcDataType === 'Livsmedelsverket' ? 'Livsmedelsverket' : 'USDA'
}

/** A saved ingredient as a card, priced at `quantity unit`. */
export function savedOption(
  entry: PantryIngredient,
  quantity: number,
  unit: string,
  extra: { per?: string; tags?: string[]; section?: string; exact?: boolean; shelves?: readonly CatalogShelf[] } = {},
): PickerOption {
  const card = cardKcal(entry, quantity, unit, extra.exact)
  return {
    id: entry.id,
    name: entry.name,
    detail: sourceLine(entry),
    image: ingredientImage(entry),
    kcal: card?.kcal ?? null,
    per: extra.per ?? card?.per ?? '',
    tags: extra.tags,
    section: extra.section,
    price: extra.shelves ? priceOf(shelfProductFor(entry, extra.shelves)) : undefined,
    disabled: card ? undefined : `går inte att räkna i ${unit}`,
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

/**
 * Ask for the weight of one piece of a product whose pack does not say.
 * Null when the user cancels; throws on an answer that is not a weight.
 */
export function promptPieceGrams(name: string): number | null {
  const answer = window.prompt(
    `Vad väger en skiva eller bit av ${name}, i gram?\n` +
      'Förpackningen säger det ofta som "ca 20 skivor" — dela vikten med antalet.',
  )
  if (answer === null) return null
  const grams = Number(answer.trim().replace(',', '.'))
  if (!(grams > 0 && grams < 2000)) throw new Error('ange en vikt i gram, t.ex. 35')
  return grams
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
  skip: ReadonlySet<number>,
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
    if (skip.has(numeric(product.code)) || !product.name) continue
    let kcal: number | null = null
    let cardPer = per ?? ''
    let disabled: string | undefined
    let askPieceGrams = false
    if (!product.per100g) disabled = 'näringsvärde saknas'
    else if (!shelf.ingredient) disabled = 'hyllan går inte att välja från'
    else {
      const q = meatGrams !== undefined ? Math.round((meatGrams / (product.edibleShare ?? 1)) * 10) / 10 : quantity
      const card = cardKcal(shelfIngredient(shelf, product, today()), q, meatGrams !== undefined ? 'g' : unit, exact)
      if (card) {
        kcal = card.kcal
        cardPer = per ?? card.per
      } else if (unit === 'st') {
        kcal = product.per100g.kcal
        cardPer = 'per 100 g'
        askPieceGrams = true
      } else disabled = `går inte att räkna i ${unit}`
    }
    out.push({
      id: shelfOptionId(shelf.id, product.code),
      name: product.name,
      detail: [product.brand, product.size].filter(Boolean).join(' · '),
      image: product.image ? { src: imageSrc(product.image), packshot: true } : null,
      kcal,
      per: cardPer,
      tags: labelTags(product.labels, product.brand),
      section: `Från hyllan: ${shelf.name}`,
      disabled,
      hint: askPieceGrams ? 'styckvikt anges när du väljer' : undefined,
      price: priceOf(product),
      ...(product.elsewhere ? { elsewhere: product.elsewhere } : {}),
      askPieceGrams,
    })
  }
  // Priced per piece first, then per 100 g, then the ones that cannot be chosen;
  // by kcal within each — the number the user is choosing on.
  const rank = (o: ShelfOption) => (o.disabled ? 2 : o.askPieceGrams ? 1 : 0)
  return out.sort((a, b) => rank(a) - rank(b) || (a.kcal ?? 0) - (b.kcal ?? 0))
}

// ---------------------------------------------------------------------------
// Replacing the product on a recipe row
// ---------------------------------------------------------------------------

type SourceRef = { fdcDataType: string | null; fdcId: number | null }

/** The saved ingredient a recipe row was priced from, by the (source, id) pair. */
export const entryFor = (row: SourceRef, pantry: readonly PantryIngredient[]): PantryIngredient | undefined =>
  row.fdcId === null ? undefined : pantry.find((p) => p.fdcId === row.fdcId && p.fdcDataType === row.fdcDataType)

/** The shelf has this saved ingredient: as one of its products, or named in `appliesTo`. */
const shelfHas = (shelf: CatalogShelf, entry: PantryIngredient): boolean =>
  shelf.appliesTo.includes(entry.id) ||
  (entry.fdcDataType === 'Willys' && shelf.products.some((p) => numeric(p.code) === entry.fdcId))

/**
 * Shelves that can stand in for a row's product: the product is on the shelf,
 * or the shelf names the saved ingredient in `appliesTo` (raw chicken from
 * Livsmedelsverket on the kyckling shelf) — and the shelves grouped with those
 * (kyckling med ben beside kyckling). Only shelves that can be chosen from.
 */
export function shelvesFor(row: SourceRef, pantry: readonly PantryIngredient[], shelves: readonly CatalogShelf[]): CatalogShelf[] {
  const entry = entryFor(row, pantry)
  const direct = shelves.filter(
    (shelf) =>
      shelf.ingredient &&
      ((entry && shelf.appliesTo.includes(entry.id)) ||
        (row.fdcDataType === 'Willys' && shelf.products.some((p) => numeric(p.code) === row.fdcId))),
  )
  const groups = new Set(direct.flatMap((s) => (s.group ? [s.group] : [])))
  // The row's own shelves first, so its tab comes first.
  return [...direct, ...shelves.filter((s) => !direct.includes(s) && s.ingredient && s.group && groups.has(s.group))]
}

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
    return { ...savedOption(entry, q, u, { exact: true, tags: savedTags(entry, list), section, shelves: list }), tab }
  }
  const now = current ? [priced(current, 'I receptet nu')] : []
  const saved = pantry.filter((e) => e.id !== current?.id && onShelves(e)).map((e) => priced(e, 'Sparade'))
  const skip = new Set(
    [current, ...pantry.filter(onShelves)].flatMap((e) => (e?.fdcDataType === 'Willys' ? [e.fdcId] : [])),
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
        per: here ? option.per : 'per 100 g',
        section: here ? option.section : option.section === 'I receptet nu' ? 'Sparade' : option.section,
      })
    }
  }
  return { tabs, options, selected: current?.id ?? null, currentTab: currentTab?.id ?? tabs[0]?.id ?? '' }
}

export { sideAtSameKcal, withProduct, withProductSameGrams } from './katalog.ts'

/** The part of a recipe that holds what the dish is eaten with. */
export const SERVING_SECTION = 'Till servering'

/** The part that holds the toppings chosen from a recipe's `toppings` (senap, räksallad…). */
export const TOPPINGS_SECTION = 'Tillbehör'

/**
 * The four kinds of base a dish is eaten with, as tabs in that order: each a
 * shelf and the saved ingredient that stands for it. A row under "Till
 * servering" whose product is on one of these shelves can become any of them,
 * whatever the recipe was written with (the user, 2026-10-29).
 */
export const SERVING_KINDS = [
  { shelf: 'ris', entry: 'ris' },
  { shelf: 'pasta', entry: 'pasta' },
  { shelf: 'potatis', entry: 'potatis' },
  { shelf: 'matbrod', entry: 'tortilla' },
] as const

/** The saved ingredient standing for each of the four kinds, in tab order. */
export const servingEntries = (pantry: readonly PantryIngredient[]): PantryIngredient[] =>
  SERVING_KINDS.flatMap((k) => pantry.filter((p) => p.id === k.entry && p.per100g.kcal > 0))

/** A base under "Till servering": the row gets the four tabs. */
export const isServingBase = (
  row: SourceRef & { section?: string },
  pantry: readonly PantryIngredient[],
  shelves: readonly CatalogShelf[],
): boolean =>
  row.section === SERVING_SECTION &&
  shelvesFor(row, pantry, shelves).some((s) => SERVING_KINDS.some((k) => k.shelf === s.id))

/**
 * Spices and water go last in an ingredient list: a pinch of salt or a glass
 * from the tap is never the product anyone is choosing, and the list reads
 * better with the real ingredients first. Display order only — the recipe
 * file keeps its own.
 */
export const goesLast = (entry: PantryIngredient | undefined, name: string): boolean =>
  entry?.category === 'kryddor' || entry?.id === 'vatten' || /^vatten\b/i.test(name)

/** Stable: the order within each group is unchanged. */
export const lastToBottom = <T,>(items: readonly T[], last: (item: T) => boolean): T[] => [
  ...items.filter((i) => !last(i)),
  ...items.filter(last),
]

/**
 * A recipe in parts ("Gryta", "Rostade rotsaker"), each with what goes last
 * moved to the bottom of its own part, so the salt for the roots stays with the
 * roots. Parts keep the order they first appear in; a recipe without sections
 * is one part.
 */
export const lastWithinSections = <T,>(
  items: readonly T[],
  sectionOf: (item: T) => string | undefined,
  last: (item: T) => boolean,
): T[] => {
  const parts = new Map<string | undefined, T[]>()
  for (const item of items) {
    const key = sectionOf(item)
    parts.set(key, [...(parts.get(key) ?? []), item])
  }
  return [...parts.values()].flatMap((part) => lastToBottom(part, last))
}
