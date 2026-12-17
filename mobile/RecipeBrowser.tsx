import { useMemo, useState } from 'react'
import type { Recipe } from '../src/schema.ts'
import { formatKcal } from '../src/format.ts'

type Props = {
  recipes: readonly Recipe[]
  image: (file: string) => string
  /** "Välj rätt till fredag 31 okt" when an empty day was tapped. */
  title: string
  /** Short labels of where each recipe already is ("Fre", "Någon dag"), for the card corner. */
  placedAt: ReadonlyMap<string, string[]>
  /** Chosen from Veckan's Lunch: the lunch dishes first, as a shelf of their own. */
  lunchFirst: boolean
  onOpen: (recipeId: string) => void
  onClose: () => void
}

/** The meal tags: lunch is a shelf of its own on the Lunch tab, not a chip. */
const HIDDEN_TAGS = new Set(['middag', 'lunch'])

/** Every plannable recipe as a card, with search and the recipes' tags as chips (all must match). */
export function RecipeBrowser({ recipes, image, title, placedAt, lunchFirst, onOpen, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const chips = useMemo(() => {
    const count = new Map<string, number>()
    for (const r of recipes) for (const t of r.tags) if (!HIDDEN_TAGS.has(t)) count.set(t, (count.get(t) ?? 0) + 1)
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'sv')).map(([t]) => t)
  }, [recipes])
  const needle = query.trim().toLowerCase()
  const shown = recipes.filter(
    (r) => (!needle || r.title.toLowerCase().includes(needle)) && tags.every((t) => r.tags.includes(t)),
  )
  // On the Lunch tab (2026-12-05, the user): "Lunchrecept" first, then "Middagsrecept".
  const shelves: { heading: string | null; recipes: Recipe[] }[] = lunchFirst
    ? [
        {
          heading: 'Lunchrecept',
          recipes: shown.filter((r) => r.tags.includes('lunch')),
        },
        {
          heading: 'Middagsrecept',
          recipes: shown.filter((r) => !r.tags.includes('lunch')),
        },
      ].filter((shelf) => shelf.recipes.length > 0)
    : [{ heading: null, recipes: shown }]

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-paper">
      <header className="pt-safe flex items-center border-b border-ink px-4">
        <button
          type="button"
          onClick={onClose}
          className="py-3 pr-4 font-sans text-[0.8rem] tracking-[0.12em] text-ink-soft uppercase"
        >
          ← Veckan
        </button>
      </header>
      <div className="pb-safe flex-1 overflow-y-auto px-4">
        <h1 className="wonk mt-5 font-display text-[1.6rem] leading-tight font-semibold text-ink">{title}</h1>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Sök recept"
          className="mt-4 block w-full border border-ink bg-raised px-3 py-2.5 font-sans text-[1rem] text-ink placeholder:text-ink-faint"
        />
        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {chips.map((tag) => {
            const on = tags.includes(tag)
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setTags(on ? tags.filter((t) => t !== tag) : [...tags, tag])}
                className={`shrink-0 border px-3 py-1.5 font-sans text-[0.8rem] ${
                  on ? 'border-ink bg-ink text-paper' : 'border-rule text-ink-soft'
                }`}
              >
                {tag}
              </button>
            )
          })}
        </div>

        {shelves.map((shelf) => (
          <section key={shelf.heading ?? 'alla'}>
            {shelf.heading && (
              <h2 className="mt-6 border-b border-ink pb-1.5 font-display text-lg font-medium text-ink">
                {shelf.heading}
              </h2>
            )}
            <ul className="mt-4 mb-6 grid grid-cols-2 gap-x-3 gap-y-4">
              {shelf.recipes.map((recipe) => {
                const placed = placedAt.get(recipe.id)
                return (
                  <li key={recipe.id}>
                    <button type="button" onClick={() => onOpen(recipe.id)} className="block w-full text-left">
                      <span className="relative block">
                        {recipe.image ? (
                          <img
                            src={image(recipe.image.file)}
                            alt=""
                            className="aspect-[4/3] w-full bg-rule object-cover"
                          />
                        ) : (
                          <span className="block aspect-[4/3] w-full bg-rule/40" />
                        )}
                        {placed && (
                          <span className="absolute top-0 right-0 bg-accent px-2 py-1 font-sans text-[0.72rem] font-semibold text-paper">
                            {placed.join(', ')}
                          </span>
                        )}
                      </span>
                      <span className="mt-1.5 line-clamp-2 min-h-[2lh] font-sans text-[0.88rem] leading-snug text-ink">
                        {recipe.title}
                      </span>
                      <span className="numerals font-sans text-[0.78rem] font-semibold text-accent">
                        {formatKcal(recipe.nutrition.perServing.kcal)} kcal
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
        {shown.length === 0 && <p className="mt-6 font-sans text-[0.9rem] text-ink-soft">Inget recept matchar.</p>}
      </div>
    </div>
  )
}
