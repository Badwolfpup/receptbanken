import { comparePlanEntries, entryKey, planKey, type Meal, type PlanEntry } from '../src/schema.ts'

/**
 * Veckan on the phone (2026-10-30): the PC's plan, changed here too, plus dishes
 * meant for "Någon dag" that only the phone keeps.
 *
 * A change to a day is applied at once and queued; the queue is sent to the PC
 * straight away when it can be reached, and otherwise first thing on Uppdatera.
 * Per day and meal the last change wins — there is one user. A day holds a dinner and,
 * now and then, a lunch (2026-12-05), each changed on its own.
 */

/** A dish without a day ("Någon dag"), phone only. */
export type Choice = {
  recipeId: string
  portions: number
  /** The saved ingredient chosen under "Till servering"; absent means as the recipe has it. */
  side?: string
}

/** Where a dish goes: a day's dinner or lunch in the plan, or "Någon dag". */
export type Placement = { date: string; meal: Meal } | 'someday'

/**
 * One change to a day, queued until the PC has it; `id` tells a sent change from a newer one.
 * A delete without `meal` is the dinner (and every delete queued before lunches existed).
 */
export type PlanOp = { id: string } & (
  | { kind: 'put'; entry: PlanEntry }
  | { kind: 'delete'; date: string; meal?: 'lunch' }
)

/** The day and meal a change is to. */
export const opKey = (op: PlanOp): string =>
  op.kind === 'put' ? entryKey(op.entry) : planKey(op.date, op.meal ?? 'middag')

/** A delete of one day's dinner or lunch. */
export const deleteOp = (id: string, date: string, meal: Meal): PlanOp =>
  meal === 'lunch' ? { id, kind: 'delete', date, meal } : { id, kind: 'delete', date }

/** The queue with this change added; an older change to the same day and meal is dropped. */
export const queueOp = (ops: readonly PlanOp[], op: PlanOp): PlanOp[] => [
  ...ops.filter((o) => opKey(o) !== opKey(op)),
  op,
]

/** The plan as the phone shows it: the PC's last known, with what is still queued on top. */
export function applyOps(entries: readonly PlanEntry[], ops: readonly PlanOp[]): PlanEntry[] {
  const byKey = new Map(entries.map((e) => [entryKey(e), e]))
  for (const op of ops) {
    if (op.kind === 'put') byKey.set(opKey(op), op.entry)
    else byKey.delete(opKey(op))
  }
  return [...byKey.values()].sort(comparePlanEntries)
}

/**
 * The key a dish's "Handla" tick is kept under. A day's tick lives on its plan entry
 * (`shop`), shared with the PC — `d:<date>` for a dinner, `l:<date>` for a lunch; a
 * "Någon dag" dish's in handla-inte.json.
 */
export const shopKey = (placement: Placement, recipeId: string): string =>
  placement === 'someday' ? `r:${recipeId}` : `${placement.meal === 'lunch' ? 'l' : 'd'}:${placement.date}`

/** A day's tick key back to its day and meal; null for a "Någon dag" dish. */
export const placementOfKey = (key: string): { date: string; meal: Meal } | null =>
  key.startsWith('d:') ? { date: key.slice(2), meal: 'middag' } : key.startsWith('l:') ? { date: key.slice(2), meal: 'lunch' } : null

/** The entry with its Handla tick set; ticked is the field absent. */
export const withShop = ({ shop: _, ...entry }: PlanEntry, on: boolean): PlanEntry =>
  on ? entry : { ...entry, shop: false }
