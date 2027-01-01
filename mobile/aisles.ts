import type { Aisles } from '../src/schema.ts'
import { lineRef, type ShopLine } from './extras.ts'
import { locale, say } from '../src/language.ts'

/**
 * The shop order (data/gangar.json, steg 4): which aisle a line is in. The phone's
 * own corrections ("Gång" on a row in the shop) win over the PC's file; then the
 * ingredient's exception, a vara's by its name, the shelf's, a vara's own (Willys'), and the category's.
 */

export type Aisle = { id: string; name: string }

export const aisleList = (aisles: Aisles | null): Aisle[] => aisles?.aisles ?? [{ id: 'resten', name: say('Resten') }]

export function aisleOf(line: ShopLine, aisles: Aisles | null, own: Readonly<Record<string, string>>): string {
  const list = aisleList(aisles)
  const known = (id: string | undefined) => (id && list.some((a) => a.id === id) ? id : undefined)
  const ref = lineRef(line)
  return (
    known(own[ref]) ??
    known(aisles?.byIngredient[ref]) ??
    known(aisles?.byName[line.name.trim().toLowerCase()]) ??
    known(line.shelf ? aisles?.byShelf[line.shelf] : undefined) ??
    known(line.aisle) ??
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
        .sort((a, b) => a.name.localeCompare(b.name, locale())),
    }))
    .filter((group) => group.lines.length > 0)
}
