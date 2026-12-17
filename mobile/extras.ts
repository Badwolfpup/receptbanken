import type { PantryIngredient, ShoppingExtra } from '../src/schema.ts'
import type { ShoppingLine } from '../src/shoppingList.ts'
import { isFreeText, type ExtraItem } from '../src/sortiment.ts'

/**
 * Extra varor on the phone (2026-10-30, the user): things to buy that no recipe
 * asks for. They live on the PC (data/inkopslista.json) and are shared with the
 * web app: a change here is applied at once, queued and sent like a plan change.
 */
export type Extra = ShoppingExtra

/** What can be added, remembered for the quick-add chips (most recent first). */
export type RecentExtra = ExtraItem

export type ExtraOp = { id: string } & ({ kind: 'put'; item: Extra } | { kind: 'delete'; itemId: string })

const opItem = (op: ExtraOp) => (op.kind === 'put' ? op.item.id : op.itemId)

/**
 * The queue with this change added; an older change to the same item is dropped — except
 * free text added and removed before the PC was reached: that is sent too, so the PC can
 * note it as a wanted vara (src/wanted.ts).
 */
export const queueExtraOp = (ops: readonly ExtraOp[], op: ExtraOp): ExtraOp[] => [
  ...ops.filter((o) => opItem(o) !== opItem(op) || (op.kind === 'delete' && o.kind === 'put' && isFreeText(o.item))),
  op,
]

/** The list as the phone shows it: the PC's last known, with what is still queued on top. */
export function applyExtraOps(items: readonly Extra[], ops: readonly ExtraOp[]): Extra[] {
  const byId = new Map(items.map((x) => [x.id, x]))
  for (const op of ops) {
    if (op.kind === 'put') byId.set(op.item.id, op.item)
    else byId.delete(op.itemId)
  }
  return [...byId.values()]
}

const RECENT_MAX = 12

const sameItem = (a: RecentExtra, b: RecentExtra) => (a.pantryId ?? a.name.toLowerCase()) === (b.pantryId ?? b.name.toLowerCase())

export const withRecent = (recent: readonly RecentExtra[], item: RecentExtra): RecentExtra[] =>
  [item, ...recent.filter((r) => !sameItem(r, item))].slice(0, RECENT_MAX)

/** A line on the shopping list: a recipe's, or an extra with its amount as typed. */
export type ShopLine = ShoppingLine & {
  extra?: true
  /** The saved ingredient, for an extra; a recipe line's key already is one. */
  pantryId?: string
  /** An extra's amount, as typed ("2 st", "stor"). */
  extraAmount?: string
  shelf?: string
  aisle?: string
  /** Picture under data/images/ when the line has no saved ingredient. */
  image?: string
  /** A shelf product's Willys code: which stores sell it (mobile/stores.ts). */
  code?: string
  /** A vara from data/varor.json (tandkräm…): sold everywhere. */
  vara?: true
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
      category: entry?.category ?? extra.category ?? 'okategoriserad',
      atHome: false,
      from: [],
      extra: true,
      ...(extra.pantryId ? { pantryId: extra.pantryId } : {}),
      ...(extra.amount ? { extraAmount: extra.amount } : {}),
      ...(extra.shelf ? { shelf: extra.shelf } : {}),
      ...(extra.aisle ? { aisle: extra.aisle } : {}),
      ...(extra.image ? { image: extra.image } : {}),
      ...(extra.code ? { code: extra.code } : {}),
      ...(!extra.pantryId && !extra.shelf && extra.aisle ? { vara: true as const } : {}),
    }
  })
}
