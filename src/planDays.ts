/** The Veckan window, shared by the plan page and the day chips on a recipe page. */

import { language, locale, say } from './language.ts'

/** After this hour, tonight's dinner is settled and the week starts tomorrow. */
const CUTOFF_HOUR = 17
export const DAYS = 7

/** English and German write a weekday with a capital inside a sentence too. */
const CAPITAL = ['en', 'de'].includes(language())

export const weekdayIn = (iso: string): string => {
  const day = WEEKDAYS[fromIso(iso).getDay()]!
  return CAPITAL ? day : day.toLowerCase()
}

/** The same for a day's label: "Today" is "today", "Fri" stays. */
export const dayIn = (label: string): string =>
  CAPITAL && WEEKDAYS.some((d) => [d, d.slice(0, 3), d.slice(0, 2)].includes(label)) ? label : label.toLowerCase()

export const WEEKDAYS = [say('Söndag'), say('Måndag'), say('Tisdag'), say('Onsdag'), say('Torsdag'), say('Fredag'), say('Lördag')]
const MONTHS =
  language() === 'sv'
    ? ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']
    : Array.from({ length: 12 }, (_, i) => new Date(2026, i, 1).toLocaleDateString(locale(), { month: 'short' }))

/** Local calendar date as YYYY-MM-DD — not toISOString, which is UTC and flips date at 01/02 in Sweden. */
export const isoLocal = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const fromIso = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}

export const dateLabel = (iso: string): string => {
  const d = fromIso(iso)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

/**
 * The rolling window: seven calendar days, starting today before 17:00 and
 * tomorrow from 17:00 on. Computed per render, so a page left open across the
 * cut-off moves on by itself next time anything changes.
 */
export function windowDays(now: Date): string[] {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (now.getHours() >= CUTOFF_HOUR) start.setDate(start.getDate() + 1)
  return Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return isoLocal(d)
  })
}

/** Today's date if it has fallen out of the window (after the cut-off) but has a dinner planned. */
export function tonightDate(now: Date, plannedDates: ReadonlySet<string>): string | null {
  const today = isoLocal(now)
  return windowDays(now)[0] !== today && plannedDates.has(today) ? today : null
}

/** "Fre"; the Germans write two letters. */
export const shortDay = (iso: string): string => WEEKDAYS[fromIso(iso).getDay()]!.slice(0, language() === 'de' ? 2 : 3)
