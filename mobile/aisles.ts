import type { Aisles } from '../src/schema.ts'
import { lineRef, type ShopLine } from './extras.ts'

/**
 * The shop order (data/gangar.json, steg 4): which aisle a line is in. The phone's
 * own corrections ("Gång" on a row in the shop) win over the PC's file; then the
 * ingredient's exception, a vara's own aisle, the shelf's, and the category's.
 */

export type Aisle = { id: string; name: string }

const FALLBACK: Aisle[] = [{ id: 'resten', name: 'Resten' }]

export const aisleList = (aisles: Aisles | null): Aisle[] => aisles?.aisles ?? FALLBACK

export function aisleOf(line: ShopLine, aisles: Aisles | null, own: Readonly<Record<string, string>>): string {
  const list = aisleList(aisles)
  const known = (id: string | undefined) => (id && list.some((a) => a.id === id) ? id : undefined)
  const ref = lineRef(line)
  return (
    known(own[ref]) ??
    known(aisles?.byIngredient[ref]) ??
    known(line.aisle) ??
    known(line.shelf ? aisles?.byShelf[line.shelf] : undefined) ??
    known(aisles?.byCategory[line.category]) ??
    // Unplaced goes to Resten, not to whatever is last (Glassdisken is, in the user's Willys).
    known('resten') ??
    list[list.length - 1]!.id
  )
}

/** The lines in walking order: aisle by aisle, by name within one. */
export function byAisle(
  lines: readonly ShopLine[],
  aisles: Aisles | null,
  own: Readonly<Record<string, string>>,
): { aisle: Aisle; lines: ShopLine[] }[] {
  return aisleList(aisles)
    .map((aisle) => ({
      aisle,
      lines: lines
        .filter((l) => aisleOf(l, aisles, own) === aisle.id)
        .sort((a, b) => a.name.localeCompare(b.name, 'sv')),
    }))
    .filter((group) => group.lines.length > 0)
}
