import { isSorted, shelfHas, sourceKey, sourceOf } from './servingBase.ts'
import type { CatalogShelf, Goods, PantryIngredient, ShoppingExtra } from './schema.ts'
import { isSwedish, locale, say, word } from './language.ts'

/**
 * Lower case without accents (crème → creme), but å, ä and ö kept: they are letters of
 * their own in Swedish, and "bär" must not find Barilla.
 */
const fold = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFD')
    // Every combining accent but the ring (å) and the two dots (ä, ö).
    .replace(/(?![\u030a\u0308])\p{Diacritic}/gu, '')
    .normalize('NFC')

/**
 * Everything that can go on the shopping list, and the search over it — shared by
 * the program's Varor and the phone's "Lägg till vara" (2026-10-30).
 *
 * A search word matches anywhere in the name or in other words for it (aliases) — Swedish
 * compounds need that: "lök" finds rödlök — with the ones where a word begins with it
 * first; and it matches a whole shelf by the shelf's name: "glass" gives every ice
 * cream, even the ones called "Pistage" or "Gräddkola". The shelf is the category;
 * products are not tagged one by one. Å, ä and ö count as letters of their own.
 */

/** What an extra on the list is made from: everything but its id and amount. */
export type ExtraItem = Omit<ShoppingExtra, 'id' | 'amount'>

/** An extra typed in by hand, not chosen from the saved ingredients, the shelves or the varor. */
export const isFreeText = (item: ExtraItem) => !item.pantryId && !item.shelf && !item.aisle

/** The same thing on the list: the same saved ingredient, or the same name. It stands there once (2026-12-29, the user). */
export const sameExtra = (a: ExtraItem, b: ExtraItem): boolean =>
  (a.pantryId !== undefined && a.pantryId === b.pantryId) || a.name.trim().toLowerCase() === b.name.trim().toLowerCase()

const AMOUNT = /^(\d+(?:,\d+)?) (\S+)$/

/** Two amounts of the same thing: "200 g" and "300 g" are "500 g", "1 st" and "3 dl" stay as both. */
export function addAmounts(a: string | undefined, b: string): string {
  if (!a) return b
  const [x, y] = [AMOUNT.exec(a), AMOUNT.exec(b)]
  const number = (m: RegExpExecArray) => Number(m[1]!.replace(',', '.'))
  if (x && y && x[2] === y[2]) return `${String(Math.round((number(x) + number(y)) * 100) / 100).replace('.', ',')} ${x[2]}`
  return `${a} + ${b}`.slice(0, 40)
}

/** Anything from a shelf, when the sort does not matter: "Yoghurt". */
export const anyOf = (shelf: CatalogShelf): ExtraItem => ({
  name: shelf.name,
  shelf: shelf.id,
  ...(shelf.ingredient?.category ? { category: shelf.ingredient.category } : {}),
  ...kindOf(shelf.kind),
})

export type CatalogItem = {
  key: string
  item: ExtraItem
  /** The heading it is listed under: its shelf, a category or "Hem och hygien". */
  group: string
  /** The shelf the group is, when it is one: its things are sorts of the same (`choices`). */
  shelf?: string
  /** The heading over the group: "Bakning" over Choklad, Mandel… (CatalogShelf.department). */
  department?: string
  /** Folded text a search word must be found in: its name and other words for it. */
  text: string
  /** Folded shelf name, id and department: a word found here brings the whole group. */
  groupText: string
  /** The user's store, when it does not sell this (data/butik.json): hidden unless asked for. */
  elsewhere?: string
}

const shelfText = (shelf: CatalogShelf) => fold(`${shelf.name} ${isSwedish() ? shelf.id : ''} ${shelf.department ? word(shelf.department) : ''}`)
const inDepartment = (department: string | undefined) => (department ? { department: word(department) } : {})

const kindOf = (kind: string | undefined) => (kind ? { kind } : {})

/** The category something on this shelf is listed under: kycklingben lie with the rest of Kyckling. */
const listedOn = (shelf: CatalogShelf, shelves: readonly CatalogShelf[]): CatalogShelf => shelves.find((s) => s.id === shelf.partOf) ?? shelf

const willysId = (code: string) => code.replace(/_[A-Z]+$/, '')

type ShelfProduct = CatalogShelf['products'][number]

/** One shelf product as a card. */
function productItem(of: CatalogShelf, p: ShelfProduct, shelves: readonly CatalogShelf[]): CatalogItem {
  const shelf = listedOn(of, shelves)
  const id = willysId(p.code)
  const name = p.name ?? ''
  return {
    key: `hylla:${id}`,
    item: {
      name,
      shelf: shelf.id,
      code: p.code,
      ...(shelf.ingredient?.category ? { category: shelf.ingredient.category } : {}),
      ...kindOf(p.kind ?? shelf.kind),
    },
    group: shelf.name,
    shelf: shelf.id,
    ...inDepartment(shelf.department),
    text: fold([name, ...(p.aliases ?? [])].join(' ')),
    groupText: shelfText(shelf),
    ...(p.elsewhere ? { elsewhere: p.elsewhere } : {}),
  }
}

/** A saved ingredient as a card: it goes on the list as the ingredient, so it merges with recipes' lines. */
const ingredientItem = (p: PantryIngredient, group: string, groupText: string): CatalogItem => ({
  key: `ingrediens:${p.id}`,
  item: { name: p.name, pantryId: p.id },
  group,
  text: fold([p.name, ...p.aliases].join(' ')),
  groupText,
})

/**
 * Varor's food (2026-11-01, the user): every saved ingredient on the shelf it belongs to,
 * not in a part of its own — that is for putting things on the list, not for reading
 * labels. A saved Willys product takes its product's place on the shelf (what finds
 * the product finds it); a table ingredient a shelf names in `appliesTo` joins that
 * shelf; the rest (loose produce, spices, jars with no shelf yet) go under their category.
 * What the user's store does not sell carries its name (`elsewhere`). An `unlisted` one is only for Varor, where it is looked after.
 */
export function sortimentFood(shelves: readonly CatalogShelf[], pantry: readonly PantryIngredient[], { unlisted = false } = {}): CatalogItem[] {
  const byProduct = new Map(pantry.filter(isSorted).map((p) => [sourceKey(p), p]))
  const placed = new Set<string>()
  const seen = new Set<string>()
  const out: CatalogItem[] = []
  for (const shelf of shelves) {
    for (const p of shelf.products) {
      const id = willysId(p.code)
      if (!p.name || seen.has(id)) continue
      seen.add(id)
      const product = productItem(shelf, p, shelves)
      const mine = byProduct.get(sourceKey(sourceOf(p.code)))
      if (!mine) {
        out.push(product)
        continue
      }
      placed.add(mine.id)
      const { elsewhere: _, ...onShelf } = product
      out.push({
        ...onShelf,
        ...ingredientItem(mine, product.group, product.groupText),
        text: fold(`${mine.name} ${mine.aliases.join(' ')} ${product.text}`),
      })
    }
  }
  for (const shelf of shelves) {
    const list = listedOn(shelf, shelves)
    for (const mine of pantry) {
      if ((mine.unlisted && !unlisted) || placed.has(mine.id) || !shelfHas(shelf, mine)) continue
      placed.add(mine.id)
      const text = list === shelf ? shelfText(shelf) : `${shelfText(list)} ${shelfText(shelf)}`
      out.push({ ...ingredientItem(mine, list.name, text), shelf: list.id, ...inDepartment(list.department), ...(shelf.lacks?.ids.includes(mine.id) ? { elsewhere: shelf.lacks.store } : {}) })
    }
  }
  for (const p of pantry) {
    // Water is never bought.
    if (placed.has(p.id) || p.id === 'vatten' || p.unlisted) continue
    const group = p.department ? word(p.department) : word(p.category).charAt(0).toUpperCase() + word(p.category).slice(1)
    out.push({ ...ingredientItem(p, group, fold(group)), ...inDepartment(p.department) })
  }
  return out
}

/**
 * The varor without a brand that matters (data/varor.json). One with a department (bakpulver)
 * carries it as its category too, so a store with an aisle for it places it there.
 */
export const goodsItems = (goods: Goods['goods'], shelves: readonly CatalogShelf[] = []): CatalogItem[] =>
  goods.map((g) => {
    const shelf = shelves.find((s) => s.id === g.shelf)
    return {
      key: `vara:${g.id}`,
      item: {
        name: g.name,
        aisle: g.aisle,
        ...(g.department ? { category: g.department.toLowerCase() } : {}),
        ...kindOf(g.kind),
      },
      group: shelf?.name ?? (g.department ? word(g.department) : say('Hem och hygien')),
      ...(shelf ? { shelf: shelf.id } : {}),
      ...inDepartment(shelf?.department ?? g.department),
      text: fold(`${g.name} ${g.query ?? ''}`),
      groupText: shelf ? shelfText(shelf) : fold(g.department ? word(g.department) : say('hem och hygien')),
    }
  })

/**
 * The items a query finds, grouped under their headings in the order the groups
 * were given, names alphabetical within one. A group whose own name matches comes
 * first and whole. An empty query finds nothing.
 */
const startsWord = (text: string, word: string) => text.startsWith(word) || text.includes(` ${word}`)

export function searchItems(items: readonly CatalogItem[], query: string): { group: string; items: CatalogItem[] }[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const groups = new Map<string, { whole: boolean; items: CatalogItem[] }>()
  for (const it of items) {
    const whole = it.groupText !== '' && words.every((w) => it.groupText.includes(w))
    if (!whole && !words.every((w) => it.text.includes(w))) continue
    const group = groups.get(it.group) ?? { whole, items: [] }
    group.whole ||= whole
    group.items.push(it)
    groups.set(it.group, group)
  }
  return [...groups.entries()]
    .sort((a, b) => Number(b[1].whole) - Number(a[1].whole))
    .map(([group, { items: found }]) => ({
      group,
      items: found.sort(
        (a, b) =>
          Number(!words.every((w) => startsWord(a.text, w))) - Number(!words.every((w) => startsWord(b.text, w))) ||
          a.item.name.localeCompare(b.item.name, locale()),
      ),
    }))
}

/** Where in the text a word stands: 0 begins a word, 1 ends one ("ost" in hamburgerost), 2 inside, 3 not there. */
const standing = (text: string, word: string): number =>
  !text.includes(word) ? 3 : startsWord(text, word) ? 0 : new RegExp(`${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u').test(text) ? 1 : 2

/** A shelf with several sorts, to open and choose from, or one thing to add at once. */
export type Choice = { shelf: string; name: string; items: CatalogItem[] } | CatalogItem
export const isShelf = (choice: Choice): choice is Extract<Choice, { items: CatalogItem[] }> => 'items' in choice

/**
 * What to choose from for a query on the phone (2026-12-29, the user): "yoghurt" is Yoghurt and
 * Matyoghurt, each opening its sorts, then what else has the word in it; "mellanmjölk" is just that.
 */
export function choices(items: readonly CatalogItem[], query: string): Choice[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const worst = (text: string) => Math.max(...words.map((w) => standing(text, w)))
  const shelves = new Map<string, Extract<Choice, { items: CatalogItem[] }> & { rank: number }>()
  for (const it of items) {
    // By its own name before its department's: "bakning" gives every shelf there. Inside a word is chance ("ost" in Rostad lök).
    const own = worst(fold(it.group))
    const rank = own <= 1 ? own : worst(it.groupText) === 0 ? 2 : 3
    if (!it.shelf || rank === 3) continue
    const at = shelves.get(it.shelf)
    if (at) at.items.push(it)
    else shelves.set(it.shelf, { shelf: it.shelf, name: it.group, items: [it], rank })
  }
  const byName = (a: CatalogItem, b: CatalogItem) => a.item.name.localeCompare(b.item.name, locale())
  const several = [...shelves.values()].filter((s) => s.items.length > 1)
  const shown = new Set(several.map((s) => s.shelf))
  const single = items
    .filter((it) => !(it.shelf && shown.has(it.shelf)))
    .map((it) => ({ it, rank: Math.min(worst(it.text), it.shelf ? (shelves.get(it.shelf)?.rank ?? 3) : worst(it.groupText)) }))
    .filter(({ rank }) => rank < 3)
    .sort((a, b) => a.rank - b.rank || byName(a.it, b.it))
  // The word inside another ("tand" in Flytande honung) only when nothing better has it.
  const good = several.length > 0 || single.some(({ rank }) => rank < 2) ? single.filter(({ rank }) => rank < 2) : single
  // The very thing asked for ("smör", "ägg") goes before any shelf.
  const isIt = ({ it }: { it: CatalogItem }) => fold(it.item.name) === words.join(' ')
  return [
    ...good.filter(isIt).map(({ it }) => it),
    ...several
      .sort((a, b) => a.rank - b.rank || a.name.length - b.name.length || a.name.localeCompare(b.name, locale()))
      .map(({ rank: _, ...shelf }) => ({ ...shelf, items: shelf.items.sort(byName) })),
    ...good.filter((s) => !isIt(s)).map(({ it }) => it),
  ]
}
