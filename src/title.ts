/**
 * A recipe title that names its ingredients follows them (the user, 2026-11-14): "Kycklingklubbor
 * med sötpotatis" becomes "Kycklingben med sötpotatis" when the klubbor are swapped for kycklingben,
 * and "… med potatis" when the base is. Only whole words, so "Krämig svamppasta" never becomes
 * "svampris"; a title that does not name the ingredient is left alone.
 */

import { inSentence, language } from './language.ts'
import type { PantryIngredient } from './schema.ts'

/**
 * The word a title uses for an ingredient: its `titleName`, else its name when that is one word
 * (or one word before a comma: "Ris, långkornigt" → "ris"). Null when it has none
 * ("Kycklingben Färska Sverige" needs a `titleName`). French, Spanish and Italian need several words
 * for one thing: "pommes de terre", "patatas fritas".
 */
export function titleNameOf(entry: Pick<PantryIngredient, 'name' | 'titleName'> | undefined): string | null {
  if (!entry) return null
  if (entry.titleName) return entry.titleName
  const head = entry.name.split(/[,(]/)[0]!.trim()
  const isWord = ['fr', 'es', 'it'].includes(language()) ? /^\p{L}[\p{L} ’-]*$/u : /^\p{L}+$/u
  return isWord.test(head) ? inSentence(head) : null
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The title with `from`'s word replaced by `to`'s, keeping a capital first letter. Unchanged when either has none. */
export function swapTitle(
  title: string,
  from: Pick<PantryIngredient, 'name' | 'titleName'> | undefined,
  to: Pick<PantryIngredient, 'name' | 'titleName'> | undefined,
): string {
  const old = titleNameOf(from)
  const next = titleNameOf(to)
  if (!old || !next || old === next) return title
  const word = new RegExp(`(?<!\\p{L})${escape(old)}(?!\\p{L})`, 'iu')
  return title.replace(word, (found) =>
    found[0] === found[0]!.toUpperCase() ? next[0]!.toUpperCase() + next.slice(1) : next,
  )
}
