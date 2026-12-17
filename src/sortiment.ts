import type { CatalogShelf, Goods, PantryIngredient, ShoppingExtra } from './schema.ts'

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
 * the web app's Sortiment tab and the phone's "Lägg till vara" (2026-10-30).
 *
 * A search word matches a product anywhere in its name, brand or labels — Swedish
 * compounds need that: "lök" finds rödlök — with the ones where a word begins with it
 * first; and it matches a whole shelf by the shelf's name: "glass" gives every ice
 * cream, even the ones called "Pistage" or "Gräddkola". The shelf is the category;
 * products are not tagged one by one. Å, ä and ö count as letters of their own.
 */

/** What an extra on the list is made from: everything but its id and amount. */
export type ExtraItem = Omit<ShoppingExtra, 'id' | 'amount'>

/** An extra typed in by hand, not chosen from the saved ingredients, the shelves or the varor. */
export const isFreeText = (item: ExtraItem) => !item.pantryId && !item.shelf && !item.aisle

export type CatalogItem = {
  key: string
  item: ExtraItem
  picture: { file: string; packshot: boolean } | null
  /** Size, or brand and size, under the name. */
  detail?: string
  /** The heading it is listed under: its shelf, a category, "Dina ingredienser" (the phone) or "Hem och hygien". */
  group: string
  /** The heading over the group: "Bakning" over Choklad, Mandel… (CatalogShelf.department). */
  department?: string
  /** Folded text a search word must be found in: name, brand, labels. */
  text: string
  /** Folded shelf name, id and department: a word found here brings the whole group. */
  groupText: string
  /** A shelf product's brand, for the Märke chips. */
  brand?: string
  /** A shelf product's labels as chips: "laktosfri", "vanilj", "2 %". */
  tags?: string[]
  /** The user's store, when it does not sell this (data/butik.json): hidden unless asked for. */
  elsewhere?: string
}

const shelfText = (shelf: CatalogShelf) => fold(`${shelf.name} ${shelf.id} ${shelf.department ?? ''}`)
const inDepartment = (department: string | undefined) => (department ? { department } : {})

const willysId = (code: string) => code.replace(/_[A-Z]+$/, '')

/**
 * A shelf's labels as filter chips: a word list ("jordgubb vanilj") is two
 * flavours, but a phrase ("kola och karamell") is one; true flags by name
 * ("mindreSocker" → "mindre socker"); the fat content as "2 %".
 */
export function shelfTags(labels: Readonly<Record<string, string | number | boolean>>): string[] {
  const tags: string[] = []
  for (const [key, value] of Object.entries(labels)) {
    if (typeof value === 'string') {
      if (value === 'okänd' || value === 'vanlig') continue
      tags.push(...(value.includes(' och ') ? [value] : value.split(' ')))
    } else if (value === true) tags.push(key.replace(/([a-zå-ö])([A-ZÅÄÖ])/g, '$1 $2').toLowerCase())
    else if (typeof value === 'number' && key === 'fett') tags.push(`${String(value).replace('.', ',')} %`)
  }
  return tags
}

type ShelfProduct = CatalogShelf['products'][number]

/** One shelf product as a card. */
function productItem(shelf: CatalogShelf, p: ShelfProduct): CatalogItem {
  const id = willysId(p.code)
  const own = p.name ?? ''
  const name = p.brand && !fold(own).includes(fold(p.brand)) ? `${own} ${p.brand}` : own
  return {
    key: `hylla:${id}`,
    item: {
      name,
      shelf: shelf.id,
      code: p.code,
      ...(shelf.ingredient?.category ? { category: shelf.ingredient.category } : {}),
      ...(p.image ? { image: p.image } : {}),
    },
    picture: p.image ? { file: p.image, packshot: true } : null,
    ...(p.size ? { detail: p.size } : {}),
    group: shelf.name,
    ...inDepartment(shelf.department),
    text: fold([name, ...Object.values(p.labels).filter((v) => typeof v === 'string')].join(' ')),
    groupText: shelfText(shelf),
    ...(p.brand ? { brand: p.brand } : {}),
    tags: shelfTags(p.labels),
    ...(p.elsewhere ? { elsewhere: p.elsewhere } : {}),
  }
}

/** A saved ingredient as a card: it goes on the list as the ingredient, so it merges with recipes' lines. */
const ingredientItem = (p: PantryIngredient, group: string, groupText: string): CatalogItem => ({
  key: `ingrediens:${p.id}`,
  item: { name: p.name, pantryId: p.id },
  picture: p.image ? { file: p.image.file, packshot: p.image.source === 'willys' } : null,
  group,
  text: fold([p.name, ...p.aliases].join(' ')),
  groupText,
})

/** Shelf products as they are, without those already saved as ingredients (Ingredienser has them). */
export function foodItems(shelves: readonly CatalogShelf[], pantry: readonly PantryIngredient[]): CatalogItem[] {
  const saved = new Set(pantry.filter((p) => p.fdcDataType === 'Willys').map((p) => String(p.fdcId)))
  const seen = new Set<string>()
  const out: CatalogItem[] = []
  for (const shelf of shelves) {
    for (const p of shelf.products) {
      const id = willysId(p.code)
      if (!p.name || saved.has(id) || seen.has(id)) continue
      seen.add(id)
      out.push(productItem(shelf, p))
    }
  }
  return out
}

/**
 * Sortiment's Mat (2026-11-01, the user): every saved ingredient on the shelf it belongs to,
 * not in a part of its own — Sortiment is for putting things on the list, not for reading
 * labels. A saved Willys product takes its product's place on the shelf (the brand and
 * label chips still apply); a table ingredient a shelf names in `appliesTo` joins that
 * shelf; the rest (loose produce, spices, jars with no shelf yet) go under their category.
 * Saved ingredients are never hidden for the store, only shelf products are.
 */
export function sortimentFood(shelves: readonly CatalogShelf[], pantry: readonly PantryIngredient[]): CatalogItem[] {
  const byWillys = new Map(pantry.filter((p) => p.fdcDataType === 'Willys').map((p) => [String(p.fdcId), p]))
  const placed = new Set<string>()
  const seen = new Set<string>()
  const out: CatalogItem[] = []
  for (const shelf of shelves) {
    for (const p of shelf.products) {
      const id = willysId(p.code)
      if (!p.name || seen.has(id)) continue
      seen.add(id)
      const product = productItem(shelf, p)
      const mine = byWillys.get(id)
      if (!mine) {
        out.push(product)
        continue
      }
      placed.add(mine.id)
      const { elsewhere: _, ...onShelf } = product
      out.push({
        ...onShelf,
        ...ingredientItem(mine, shelf.name, product.groupText),
        text: fold(`${mine.name} ${mine.aliases.join(' ')} ${product.text}`),
        ...(product.detail ? { detail: product.detail } : {}),
      })
    }
  }
  for (const shelf of shelves) {
    for (const id of shelf.appliesTo ?? []) {
      const mine = pantry.find((p) => p.id === id)
      if (!mine || placed.has(mine.id)) continue
      placed.add(mine.id)
      out.push({ ...ingredientItem(mine, shelf.name, shelfText(shelf)), ...inDepartment(shelf.department) })
    }
  }
  for (const p of pantry) {
    // Water is never bought.
    if (placed.has(p.id) || p.id === 'vatten') continue
    const group = p.department ?? p.category.charAt(0).toUpperCase() + p.category.slice(1)
    out.push({ ...ingredientItem(p, group, fold(group)), ...inDepartment(p.department) })
  }
  return out
}

/**
 * The varor without a brand that matters (data/varor.json). One with a department (bakpulver)
 * carries it as its category too, so a store with an aisle for it places it there.
 */
export const goodsItems = (goods: Goods['goods']): CatalogItem[] =>
  goods.map((g) => ({
    key: `vara:${g.id}`,
    item: {
      name: g.name,
      aisle: g.aisle,
      ...(g.department ? { category: g.department.toLowerCase() } : {}),
      ...(g.image ? { image: g.image } : {}),
    },
    picture: g.image ? { file: g.image, packshot: true } : null,
    group: g.department ?? 'Hem och hygien',
    ...inDepartment(g.department),
    text: fold(`${g.name} ${g.query ?? ''}`),
    groupText: fold(g.department ?? 'hem och hygien'),
  }))

/**
 * The saved ingredients as one group, first in the phone's search ("Lägg till vara"). One in a
 * department, its own or its shelf's, is found by it: "bakning" gives strösocker too.
 */
export function ingredientItems(pantry: readonly PantryIngredient[], shelves: readonly CatalogShelf[]): CatalogItem[] {
  const departments = shelves.filter((s) => s.department)
  return pantry.map((p) => {
    const shelf = departments.find(
      (s) =>
        s.appliesTo.includes(p.id) ||
        (p.fdcDataType === 'Willys' && s.products.some((product) => willysId(product.code) === String(p.fdcId))),
    )
    return ingredientItem(p, 'Dina ingredienser', fold(p.department ?? shelf?.department ?? ''))
  })
}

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
          a.item.name.localeCompare(b.item.name, 'sv'),
      ),
    }))
}

/**
 * One name per brand for the Märke chips: Willys writes "Arla Ko" beside "Arla"
 * and "Garant Eko" beside "Garant", so a brand that starts with another brand's
 * name followed by a space is counted as that brand.
 */
export function brandNames(brands: readonly string[]): Map<string, string> {
  const unique = [...new Set(brands)].sort((a, b) => a.length - b.length)
  const out = new Map<string, string>()
  for (const brand of unique) {
    const base = unique.find((b) => b !== brand && brand.toLowerCase().startsWith(`${b.toLowerCase()} `))
    out.set(brand, base ? (out.get(base) ?? base) : brand)
  }
  return out
}
