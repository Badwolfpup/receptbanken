import { hasClips, totalMinutes, type Ingredient, type Recipe } from './schema.ts'
import { locale, word } from './language.ts'

/**
 * Search and filter logic, kept out of the components so it can be reasoned about
 * (and later tested) without rendering anything.
 */

export type SortKey = 'kcal-asc' | 'kcal-desc' | 'title' | 'newest' | 'rating'

export type Filters = {
  query: string
  maxKcal: number | null
  maxMinutes: number | null
  tags: string[]
  /** Small steps with clips for Laga-läget: true only those done, false only those left. */
  clips: boolean | null
  sort: SortKey
}

export const EMPTY_FILTERS: Filters = {
  query: '',
  maxKcal: null,
  maxMinutes: null,
  tags: [],
  clips: null,
  sort: 'kcal-asc',
}

export const isFiltered = (f: Filters): boolean =>
  f.query.trim() !== '' || f.maxKcal !== null || f.maxMinutes !== null || f.clips !== null || f.tags.length > 0

/**
 * Fold accents so "lok" finds "lök" and "bar" finds "bär".
 *
 * Swedish treats å, ä and ö as distinct letters rather than accented vowels, so
 * this is not how the alphabet works — but it is how people type when they are
 * searching quickly, and a search box should be forgiving.
 */
export const fold = (value: string): string =>
  value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')

/** A row's other names, from its saved ingredient ("köttfärs" for Blandfärs 50/50). */
export type AliasesOf = (ingredient: Ingredient) => readonly string[]

/**
 * How well a recipe matches a search, for ordering (2026-11-01, the user): 0 every word
 * in the title, 1 in the title, description, tags and kitchen, 2 only with the
 * ingredients and their saved aliases too. Null when some word is nowhere.
 */
export function matchRank(recipe: Recipe, query: string, aliasesOf: AliasesOf = () => []): number | null {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return 0
  const title = fold(recipe.title)
  const about = `${title} ${fold([recipe.description, recipe.cuisine ?? '', ...recipe.tags, ...recipe.tags.map((t) => word(t, 1))].join(' '))}`
  const all = `${about} ${fold(recipe.ingredients.flatMap((i) => [i.name, ...aliasesOf(i)]).join(' '))}`
  const has = (text: string) => words.every((word) => text.includes(word))
  return has(title) ? 0 : has(about) ? 1 : has(all) ? 2 : null
}

export const kcalOf = (recipe: Recipe): number => recipe.nutrition.perServing.kcal

export function applyFilters(recipes: readonly Recipe[], filters: Filters, aliasesOf?: AliasesOf): Recipe[] {
  const rank = new Map(recipes.map((r) => [r, matchRank(r, filters.query, aliasesOf)]))
  const matched = recipes.filter((recipe) => {
    if (rank.get(recipe) === null) return false
    if (filters.maxKcal !== null && kcalOf(recipe) > filters.maxKcal) return false
    if (filters.maxMinutes !== null && totalMinutes(recipe) > filters.maxMinutes) return false
    if (filters.tags.length > 0 && !filters.tags.every((tag) => recipe.tags.includes(tag))) return false
    if (filters.clips !== null && hasClips(recipe) !== filters.clips) return false
    return true
  })

  const sorted = [...matched]
  switch (filters.sort) {
    case 'kcal-asc':
      sorted.sort((a, b) => kcalOf(a) - kcalOf(b))
      break
    case 'kcal-desc':
      sorted.sort((a, b) => kcalOf(b) - kcalOf(a))
      break
    case 'title':
      sorted.sort((a, b) => a.title.localeCompare(b.title, locale()))
      break
    case 'newest':
      sorted.sort(
        (a, b) => b.meta.createdAt.localeCompare(a.meta.createdAt) || a.title.localeCompare(b.title, locale()),
      )
      break
    case 'rating':
      // Highest first; unrated recipes go to the end rather than counting as zero.
      sorted.sort(
        (a, b) =>
          (b.meta.rating ?? 0) - (a.meta.rating ?? 0) || a.title.localeCompare(b.title, locale()),
      )
      break
  }
  // A search puts title matches first, then description, then ingredients; the
  // chosen order holds within each (sort is stable).
  if (filters.query.trim()) sorted.sort((a, b) => rank.get(a)! - rank.get(b)!)
  return sorted
}

/** Tags across the whole bank, most used first, then alphabetically for stability. */
export function collectTags(recipes: readonly Recipe[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const recipe of recipes) {
    for (const tag of recipe.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, locale()))
}

/** The calorie span of a set of recipes, used for the header line and the scale bars. */
export function kcalRange(recipes: readonly Recipe[]): { min: number; max: number } | null {
  if (recipes.length === 0) return null
  const values = recipes.map(kcalOf)
  return { min: Math.min(...values), max: Math.max(...values) }
}

/**
 * Slider ceiling: the highest recipe rounded up to the next 50, with a floor of 300
 * so a bank of light breakfasts still gives the slider somewhere to travel.
 */
export function kcalCeiling(recipes: readonly Recipe[]): number {
  const range = kcalRange(recipes)
  if (!range) return 800
  return Math.max(300, Math.ceil(range.max / 50) * 50)
}

export const TIME_PRESETS: { label: string; minutes: number }[] = [
  { label: '≤ 15 min', minutes: 15 },
  { label: '≤ 30 min', minutes: 30 },
  { label: '≤ 1 tim', minutes: 60 },
]
