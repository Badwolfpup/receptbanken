import type { ShoppingExtra, Wanted } from './schema.ts'
import { isFreeText } from './sortiment.ts'
import { locale } from './language.ts'

/**
 * Önskade varor (data/onskade-varor.json, 2026-12-17, the user): every extra vara typed in by
 * hand is something the assortment lacks, so it is kept here when it leaves the shopping
 * list — bought, removed or regretted alike — and tells which products to fetch next.
 */

/** Names are the same thing whatever the capitals and spacing. */
const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ')

/** The log after an extra was added or changed; null when there is nothing to note. */
export function noteWanted(wanted: Wanted, extra: ShoppingExtra, today: string): Wanted | null {
  if (!isFreeText(extra)) return null
  const before = wanted.added.find((a) => a.id === extra.id)
  if (before?.name === extra.name) return null
  return {
    ...wanted,
    // A corrected name replaces the misspelt one; it is still the same wish.
    added: before
      ? wanted.added.map((a) => (a === before ? { ...a, name: extra.name } : a))
      : [...wanted.added, { id: extra.id, name: extra.name, date: today }],
  }
}

/** What is still to fetch, the most often added first, then the latest. */
export function openWanted(wanted: Wanted): { name: string; times: number; last: string }[] {
  const done = new Set(wanted.done.map((d) => key(d.name)))
  const byName = new Map<string, { name: string; times: number; last: string }>()
  for (const a of wanted.added) {
    if (done.has(key(a.name))) continue
    const at = byName.get(key(a.name))
    byName.set(key(a.name), {
      name: a.name,
      times: (at?.times ?? 0) + 1,
      last: at && at.last > a.date ? at.last : a.date,
    })
  }
  return [...byName.values()].sort((a, b) => b.times - a.times || b.last.localeCompare(a.last) || a.name.localeCompare(b.name, locale()))
}

/** Ticked off: fetched, already there, or not wanted — `note` says which. It does not come back. */
export const withDone = (wanted: Wanted, name: string, note: string, today: string): Wanted => ({
  ...wanted,
  done: [...wanted.done.filter((d) => key(d.name) !== key(name)), { name, date: today, note }],
})
