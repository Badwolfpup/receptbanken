import { aiOn } from '../src/aiOn.ts'
import { useMemo, useState, type ReactNode } from 'react'
import { clipsOn } from '../src/clipsOn.ts'
import { hasClips, type PantryIngredient, type Recipe } from '../src/schema.ts'
import { matchRank } from '../src/filtering.ts'
import { formatKcal } from '../src/format.ts'
import { formatYield, isBaking, perOne } from '../src/baking.ts'
import { say, word } from '../src/language.ts'
import { locale } from '../src/language.ts'

type Props = {
  recipes: readonly Recipe[]
  pantry: readonly PantryIngredient[]
  /** For a day in Veckan: dishes only. Otherwise baking and desserts have a tab of their own. */
  forDay: boolean
  image: (file: string) => string
  /** "Välj rätt till fredag 31 okt" when an empty day was tapped. */
  title: string
  /** Short labels of where each recipe already is ("Fre", "Någon dag"), for the card corner. */
  placedAt: ReadonlyMap<string, string[]>
  /** Chosen from Veckan's Lunch: the lunch dishes first, as a shelf of their own. */
  lunchFirst: boolean
  onOpen: (recipeId: string) => void
  /** Absent on the Recept tab: there is nothing under it to go back to. */
  onClose?: () => void
  /** On the Recept tab: the ways to a new one, over the search. */
  above?: ReactNode
}

/** The meal tags: lunch is a shelf of its own on the Lunch tab, not a chip. */
const HIDDEN_TAGS = new Set(['middag', 'lunch'])

/** Every plannable recipe as a card, with search and the recipes' tags as chips (all must match). */
export function RecipeBrowser({ recipes: all, pantry, forDay, image, title, placedAt, lunchFirst, onOpen, onClose, above }: Props) {
  const [baking, setBaking] = useState(false)
  const recipes = useMemo(() => all.filter((r) => isBaking(r) === (baking && !forDay)), [all, baking, forDay])
  const [query, setQuery] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [onlyClips, setOnlyClips] = useState(false)
  const chips = useMemo(() => {
    const count = new Map<string, number>()
    for (const r of recipes) for (const t of r.tags) if (!HIDDEN_TAGS.has(t)) count.set(t, (count.get(t) ?? 0) + 1)
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], locale())).map(([t]) => t)
  }, [recipes])
  const aliases = useMemo(() => new Map(pantry.map((p) => [`${p.fdcDataType}:${p.fdcId}`, p.aliases])), [pantry])
  // The same search as on the computer: a match in the title first, then the rest.
  const shown = recipes
    .filter((r) => tags.every((t) => r.tags.includes(t)) && (!onlyClips || hasClips(r)))
    .flatMap((recipe) => {
      const rank = matchRank(recipe, query, (i) => aliases.get(`${i.fdcDataType}:${i.fdcId}`) ?? [])
      return rank === null ? [] : [{ recipe, rank }]
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ recipe }) => recipe)
  // On the Lunch tab (2026-12-05, the user): "Lunchrecept" first, then "Middagsrecept".
  const shelves: { heading: string | null; recipes: Recipe[] }[] = lunchFirst
    ? [
        {
          heading: say('Lunchrecept'),
          recipes: shown.filter((r) => r.tags.includes('lunch')),
        },
        {
          heading: say('Middagsrecept'),
          recipes: shown.filter((r) => !r.tags.includes('lunch')),
        },
      ].filter((shelf) => shelf.recipes.length > 0)
    : [{ heading: null, recipes: shown }]

  return (
    <div className={onClose ? 'fixed inset-0 z-30 flex flex-col bg-paper' : ''}>
      {onClose && <header className="pt-safe flex items-center border-b border-ink px-4">
        <button
          type="button"
          onClick={onClose}
          className="py-3 pr-4 font-sans text-[0.8rem] tracking-[0.12em] text-ink-soft uppercase"
        >
          {say('← Veckan')}
        </button>
      </header>}
      <div className={onClose ? 'pb-safe flex-1 overflow-y-auto px-4' : ''}>
        <h1 className={`wonk font-display leading-tight font-semibold text-ink ${onClose ? 'mt-5 text-[1.6rem]' : 'flex min-h-12 items-center text-[1.9rem]'}`}>{title}</h1>
        {above}
        {!forDay && (
          <div className="mt-4 grid grid-cols-2 border border-ink" role="tablist" aria-label={say('Sorts recept')}>
            {[false, true].map((b) => (
              <button
                key={String(b)}
                type="button"
                role="tab"
                aria-selected={baking === b}
                onClick={() => {
                  setBaking(b)
                  setTags([])
                  setOnlyClips(false)
                }}
                className={`min-h-12 px-2 py-2 font-sans text-[0.95rem] ${baking === b ? 'bg-ink text-paper' : 'text-ink'} [&:not(:first-child)]:border-l [&:not(:first-child)]:border-ink`}
              >
                {b ? say('Bakning och dessert') : say('Mat')}
              </button>
            ))}
          </div>
        )}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={say('Sök på namn eller ingrediens')}
          aria-label={say('Sök recept')}
          className="mt-4 block w-full border border-ink bg-raised px-3 py-2.5 font-sans text-[1rem] text-ink placeholder:text-ink-faint"
        />
        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {clipsOn && (onlyClips || recipes.some(hasClips)) && (
            <button
              type="button"
              onClick={() => setOnlyClips(!onlyClips)}
              className={`shrink-0 border px-3 py-1.5 font-sans text-[0.8rem] ${
                onlyClips ? 'border-ink bg-ink text-paper' : 'border-rule text-ink-soft'
              }`}
            >
              {say('med klipp')}
            </button>
          )}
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
                {word(tag)}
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
                        {clipsOn && hasClips(recipe) && (
                          <span className="absolute bottom-0 left-0 bg-paper px-2 py-1 font-sans text-[0.72rem] font-semibold text-ink">
                            {say('Klipp')}
                          </span>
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
                      <span className={`numerals font-sans text-[0.78rem] ${isBaking(recipe) ? 'text-ink-soft' : 'font-semibold text-accent'}`}>
                        {isBaking(recipe) ? say('{0}, {1} kcal {2}', formatYield(recipe), formatKcal(recipe.nutrition.perServing.kcal), perOne(recipe)) : say('{0} kcal', formatKcal(recipe.nutrition.perServing.kcal))}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
        {shown.length === 0 && recipes.length > 0 && <p className="mt-6 font-sans text-[0.9rem] text-ink-soft">{say('Inget recept matchar.')}</p>}
        {recipes.length === 0 && (
          <div className="mt-6 space-y-2 font-sans text-[1.05rem] leading-relaxed text-ink">
            <h2 className="wonk font-display text-[1.5rem] leading-tight font-semibold">{say('Här är tomt än')}</h2>
            <p>{say('Lägg till ditt första recept. Du kan söka, klistra in en adress eller skriva ett eget.')}</p>
            {aiOn && <p className="text-ink-soft">{say('Du kan också fota det eller klistra in texten, så gör AI:n klart det.')}</p>}
          </div>
        )}
      </div>
    </div>
  )
}
