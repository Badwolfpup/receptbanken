import { shownAmount } from '../src/amounts.ts'
import type { PantryIngredient, ShoppingExtra } from '../src/schema.ts'
import { formatBuy, type ShoppingLine } from '../src/shoppingList.ts'
import type { Joined } from '../src/together.ts'
import { sameExtra, type ExtraItem } from '../src/sortiment.ts'

/**
 * Extra varor on the phone (2026-10-30, the user): things to buy that no recipe
 * asks for. They are in the bank (data/inkopslista.json), like the week.
 */
export type Extra = ShoppingExtra

/** What can be added, remembered for the quick-add chips (most recent first). */
export type RecentExtra = ExtraItem

const RECENT_MAX = 12

export const withRecent = (recent: readonly RecentExtra[], item: RecentExtra): RecentExtra[] =>
  [item, ...recent.filter((r) => !sameExtra(r, item))].slice(0, RECENT_MAX)

/** A line on the shopping list: a recipe's, or an extra with its amount as typed. */
export type ShopLine = ShoppingLine & {
  extra?: true
  /** The saved ingredient, for an extra; a recipe line's key already is one. */
  pantryId?: string
  /** An extra's amount, as typed ("2 st", "stor"). */
  extraAmount?: string
  shelf?: string
  aisle?: string
  /** Its picture when it is no saved ingredient (src/pictures.ts). */
  kind?: string
  /** A shelf product's Willys code: which stores sell it (mobile/stores.ts). */
  code?: string
  /** A vara from data/varor.json (tandkräm…): sold everywhere. */
  vara?: true
  /** A recipe's line that is among the extra varor too: one row for both (src/together.ts). */
  joined?: Joined
}

/** What a row says to buy, or undefined for an extra with no amount. */
export const amountOf = (line: ShopLine): string | undefined => {
  const amount = line.extra ? line.extraAmount : (line.joined?.amount ?? formatBuy(line))
  return amount && shownAmount(amount)
}

/** Everything a row goes by in the basket: its own key, and those of the extra varor joined with it. */
const basketKeys = (line: ShopLine): string[] => [line.key, ...(line.joined?.extras.map(extraKey) ?? [])]

/** In the basket; also when only the extra vara was put there, before a recipe that it covers wanted it too. */
export const inBasket = (line: ShopLine, basket: readonly string[]): boolean =>
  basket.includes(line.key) || (line.joined?.enough === true && line.joined.extras.every((x) => basket.includes(extraKey(x))))

export function toggleBasket(line: ShopLine, basket: readonly string[]): string[] {
  const keys = basketKeys(line)
  const rest = basket.filter((k) => !keys.includes(k))
  return inBasket(line, basket) ? rest : [...rest, ...keys]
}

const nameRef = (name: string) => `n:${name.trim().toLowerCase()}`

/** What a line's aisle correction is kept under: the saved ingredient, or the name, so it sticks. */
export const lineRef = (line: ShopLine): string => (line.extra ? (line.pantryId ?? nameRef(line.name)) : line.key)

/** The corrected aisles after a free-text extra changed its name: the new name keeps the old one's. */
export function renameAisle(own: Readonly<Record<string, string>>, from: string, to: string): Record<string, string> {
  const aisle = own[nameRef(from)]
  return aisle && !own[nameRef(to)] ? { ...own, [nameRef(to)]: aisle } : { ...own }
}

export const extraKey = (extra: Extra) => `x:${extra.id}`

export function extraLines(extras: readonly Extra[], pantry: readonly PantryIngredient[]): ShopLine[] {
  return extras.map((extra) => {
    const entry = extra.pantryId ? pantry.find((p) => p.id === extra.pantryId) : undefined
    return {
      key: extraKey(extra),
      name: entry?.name ?? extra.name,
      amounts: [],
      buy: null,
      category: entry?.category ?? extra.category ?? 'okategoriserad',
      atHome: false,
      from: [],
      extra: true,
      ...(extra.pantryId ? { pantryId: extra.pantryId } : {}),
      ...(extra.amount ? { extraAmount: extra.amount } : {}),
      ...((entry?.shelf ?? extra.shelf) ? { shelf: entry?.shelf ?? extra.shelf } : {}),
      ...(extra.aisle ? { aisle: extra.aisle } : {}),
      ...(extra.kind ? { kind: extra.kind } : {}),
      ...(extra.code ? { code: extra.code } : {}),
      ...(!extra.pantryId && !extra.shelf && extra.aisle ? { vara: true as const } : {}),
    }
  })
}
