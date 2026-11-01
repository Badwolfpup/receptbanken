import type { ShoppingLine } from '../src/shoppingList.ts'

/**
 * What is at home (docs/mobilapp-plan.html, steg 3), keyed by shopping-line key
 * (the saved ingredient's id). Two layers: what the user always has, kept for
 * good, and this trip's exceptions to it, kept until the list is emptied.
 */
export type Home = {
  /** "Alltid": always at home. */
  always: string[]
  /** Spices and water start as always at home; these the user has said are not. */
  never: string[]
  /** This trip: at home although not always. */
  home: string[]
  /** This trip: run out of although always at home. */
  buy: string[]
}

export const EMPTY_HOME: Home = { always: [], never: [], home: [], buy: [] }

const without = (list: readonly string[], key: string) => list.filter((k) => k !== key)
const plus = (list: readonly string[], key: string) => (list.includes(key) ? [...list] : [...list, key])

/** At home as a rule: marked "Alltid", or a spice or water not unmarked. */
export const usuallyHome = (home: Home, line: ShoppingLine): boolean =>
  home.always.includes(line.key) || (line.atHome && !home.never.includes(line.key))

/** At home this time: the rule, unless this trip says otherwise. */
export const atHome = (home: Home, line: ShoppingLine): boolean =>
  home.buy.includes(line.key) ? false : home.home.includes(line.key) ? true : usuallyHome(home, line)

/** Tapping the row: at home this time, or not. */
export function toggleThisTime(home: Home, line: ShoppingLine): Home {
  const key = line.key
  if (usuallyHome(home, line)) {
    return home.buy.includes(key) ? { ...home, buy: without(home.buy, key) } : { ...home, buy: plus(home.buy, key) }
  }
  return home.home.includes(key) ? { ...home, home: without(home.home, key) } : { ...home, home: plus(home.home, key) }
}

/** "Alltid": always at home from now on, or no longer. This trip's exceptions for it go. */
export function toggleAlways(home: Home, line: ShoppingLine): Home {
  const key = line.key
  const trip = { home: without(home.home, key), buy: without(home.buy, key) }
  if (usuallyHome(home, line)) {
    return {
      ...trip,
      always: without(home.always, key),
      never: line.atHome ? plus(home.never, key) : home.never,
    }
  }
  return { ...trip, always: line.atHome ? home.always : plus(home.always, key), never: without(home.never, key) }
}
