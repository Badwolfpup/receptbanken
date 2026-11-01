import type { PlanEntry } from '../src/schema.ts'

/**
 * Veckan on the phone (2026-10-30): the PC's plan, changed here too, plus dishes
 * meant for "Någon dag" that only the phone keeps.
 *
 * A change to a day is applied at once and queued; the queue is sent to the PC
 * straight away when it can be reached, and otherwise first thing on Uppdatera.
 * Per day the last change wins — there is one user.
 */

/** A dish without a day ("Någon dag"), phone only. */
export type Choice = {
  recipeId: string
  portions: number
  /** The saved ingredient chosen under "Till servering"; absent means as the recipe has it. */
  side?: string
}

/** Where a dish goes: a day in the plan, or "Någon dag". */
export type Placement = { date: string } | 'someday'

/** One change to a day, queued until the PC has it; `id` tells a sent change from a newer one. */
export type PlanOp = { id: string } & ({ kind: 'put'; entry: PlanEntry } | { kind: 'delete'; date: string })

export const opDate = (op: PlanOp): string => (op.kind === 'put' ? op.entry.date : op.date)

/** The queue with this change added; an older change to the same day is dropped. */
export const queueOp = (ops: readonly PlanOp[], op: PlanOp): PlanOp[] => [
  ...ops.filter((o) => opDate(o) !== opDate(op)),
  op,
]

/** The plan as the phone shows it: the PC's last known, with what is still queued on top. */
export function applyOps(entries: readonly PlanEntry[], ops: readonly PlanOp[]): PlanEntry[] {
  const byDate = new Map(entries.map((e) => [e.date, e]))
  for (const op of ops) {
    if (op.kind === 'put') byDate.set(op.entry.date, op.entry)
    else byDate.delete(op.date)
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * The key a dish's "Handla" tick is kept under. A day's tick lives on its plan entry
 * (`shop`), shared with the PC; a "Någon dag" dish's in handla-inte.json.
 */
export const shopKey = (placement: Placement, recipeId: string): string =>
  placement === 'someday' ? `r:${recipeId}` : `d:${placement.date}`

/** The entry with its Handla tick set; ticked is the field absent. */
export const withShop = ({ shop: _, ...entry }: PlanEntry, on: boolean): PlanEntry =>
  on ? entry : { ...entry, shop: false }
