import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { currentTheme, setTheme, type Theme } from './theme.ts'
import { loadRecipes, loadIngredients, loadWeight, type WeightData } from './api.ts'
import { dailyTargetKcal } from './schema.ts'
import type { Ingredient, Recipe, PantryIngredient, WeightLog } from './schema.ts'
import { formatKcal, formatRecipeCount } from './format.ts'
import {
  EMPTY_FILTERS,
  applyFilters,
  collectTags,
  kcalCeiling,
  kcalRange,
  type Filters,
} from './filtering.ts'
import { RecipeCard } from './components/RecipeCard.tsx'
import { FilterBar } from './components/FilterBar.tsx'
import { RecipeDetail } from './components/RecipeDetail.tsx'
import { IngredientGrid } from './components/IngredientGrid.tsx'
import { Calculator } from './components/Calculator.tsx'
import { WeightView } from './components/WeightView.tsx'
import { PlanView } from './components/PlanView.tsx'
import { BreakfastView } from './components/BreakfastView.tsx'
import { FindView } from './components/FindView.tsx'
import { isBreakfast } from './breakfast.ts'
import { SortimentView } from './components/SortimentView.tsx'
import { TonightPanel } from './components/TonightPanel.tsx'
import { useRoute, INGREDIENTS_HREF, SORTIMENT_HREF, CALCULATOR_HREF, WEIGHT_HREF, PLAN_HREF, BREAKFAST_HREF, FIND_HREF, ARCHIVE_HREF, type Route } from './routing.ts'

type NavItem = { href: string; label: string; match: Route['name'] }

/** Three groups: what to eat, what to buy, and the tools. */
const NAV: NavItem[][] = [
  [
    { href: '#', label: 'Recept', match: 'list' },
    { href: PLAN_HREF, label: 'Veckan', match: 'plan' },
    { href: BREAKFAST_HREF, label: 'Frukost', match: 'breakfast' },
  ],
  [
    { href: SORTIMENT_HREF, label: 'Sortiment', match: 'sortiment' },
    { href: INGREDIENTS_HREF, label: 'Ingredienser', match: 'ingredients' },
    { href: FIND_HREF, label: 'Hitta recept', match: 'find' },
  ],
  [
    { href: CALCULATOR_HREF, label: 'Kalkylator', match: 'calculator' },
    { href: WEIGHT_HREF, label: 'Vikt', match: 'weight' },
  ],
]

/**
 * The nav stays at the top while the page scrolls. Its height is published as --nav-h,
 * so the recipe list's sticky filter bar can sit just under it however the nav wraps.
 */
export function Nav({ current }: { current: Route['name'] }) {
  const ref = useRef<HTMLElement>(null)
  const [theme, setThemeState] = useState<Theme>(currentTheme)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    // Only sticky on a wide screen, where it is one row; on a narrow one it would cover a third of it.
    const publish = () =>
      document.documentElement.style.setProperty(
        '--nav-h',
        getComputedStyle(el).position === 'sticky' ? `${el.offsetHeight}px` : '0px',
      )
    publish()
    const observer = new ResizeObserver(publish)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    setThemeState(next)
  }

  return (
    <header ref={ref} className="z-30 border-b border-rule bg-paper/92 backdrop-blur-md lg:sticky lg:top-0">
      <nav aria-label="Huvudmeny" className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-6 py-3.5">
        <a href="#" className="wonk mr-1 flex items-center gap-2.5 font-display text-[1.3rem] font-bold text-ink">
          <span aria-hidden="true" className="bowl inline-block h-[15px] w-[26px] bg-salvia" />
          Receptbanken
        </a>
        {NAV.map((group, i) => (
          <div key={i} className={`flex flex-wrap gap-0.5 ${i === NAV.length - 1 ? 'lg:ml-auto' : ''}`}>
            {group.map(({ href, label, match }) => {
              const active = current === match || (match === 'list' && (current === 'recipe' || current === 'archive'))
              return (
                <a
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-full px-3 py-2 font-sans text-[0.93rem] transition-colors ${
                    active ? 'bg-accent-soft font-semibold text-ink' : 'text-ink-soft hover:bg-sunk hover:text-ink'
                  }`}
                >
                  {label}
                </a>
              )
            })}
          </div>
        ))}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Byt till ljust läge' : 'Byt till mörkt läge'}
          title={theme === 'dark' ? 'Ljust läge' : 'Mörkt läge'}
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-sunk hover:text-ink"
        >
          {theme === 'dark' ? (
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4.2" />
              <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
            </svg>
          )}
        </button>
      </nav>
    </header>
  )
}

export function App() {
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [ingredients, setIngredients] = useState<PantryIngredient[]>([])
  const [invalid, setInvalid] = useState<{ file: string; error: string }[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [weight, setWeight] = useState<WeightData | null>(null)
  const route = useRoute()

  useEffect(() => {
    Promise.all([loadRecipes(), loadIngredients(), loadWeight()])
      .then(([recipeResult, pantry, weightData]) => {
        setRecipes(recipeResult.recipes)
        setInvalid(recipeResult.invalid)
        setIngredients(pantry)
        setWeight(weightData)
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const latestWeighIn = weight?.log.entries[weight.log.entries.length - 1] ?? null
  const dailyTarget =
    weight && latestWeighIn
      ? dailyTargetKcal(weight.profile, latestWeighIn.kg, latestWeighIn.date)
      : null

  const setWeightLog = (log: WeightLog) =>
    setWeight((prev) => (prev ? { ...prev, log } : prev))

  // Breakfasts live in their own tab; the main list, its tag chips and the
  // dinner plan are for meals.
  const meals = useMemo(() => recipes.filter((r) => !isBreakfast(r)), [recipes])
  const breakfasts = useMemo(() => recipes.filter((r) => isBreakfast(r) && !r.meta.archived), [recipes])
  // Archived recipes are the same list with the same filters, just on their own page.
  const archived = useMemo(() => meals.filter((r) => r.meta.archived), [meals])
  const inArchive = route.name === 'archive'
  const listed = useMemo(
    () => (inArchive ? archived : meals.filter((r) => !r.meta.archived)),
    [inArchive, archived, meals],
  )
  const isList = route.name === 'list' || inArchive

  const tags = useMemo(() => collectTags(listed), [listed])
  const ceiling = useMemo(() => kcalCeiling(listed), [listed])
  const range = useMemo(() => kcalRange(listed), [listed])
  // A search finds a row by its saved ingredient's other names too: "köttfärs" finds Blandfärs 50/50.
  const aliasesOf = useMemo(() => {
    const byId = new Map(ingredients.map((p) => [`${p.fdcDataType}:${p.fdcId}`, p.aliases]))
    return (i: Ingredient) => byId.get(`${i.fdcDataType}:${i.fdcId}`) ?? []
  }, [ingredients])
  const visible = useMemo(() => applyFilters(listed, filters, aliasesOf), [listed, filters, aliasesOf])

  const upsert = (updated: Recipe) =>
    setRecipes((all) => all.map((r) => (r.id === updated.id ? updated : r)))
  const drop = (id: string) => setRecipes((all) => all.filter((r) => r.id !== id))
  /** A product was replaced in every recipe on disk: take both lists afresh. */
  const reloadAll = async () => {
    const [recipeResult, pantry] = await Promise.all([loadRecipes(), loadIngredients()])
    setRecipes(recipeResult.recipes)
    setInvalid(recipeResult.invalid)
    setIngredients(pantry)
  }
  /** A product picked from a katalog shelf was saved; keep the list alphabetical, as the server sends it. */
  const saveIngredient = (entry: PantryIngredient) =>
    setIngredients((all) =>
      [...all.filter((i) => i.id !== entry.id), entry].sort((a, b) => a.name.localeCompare(b.name, 'sv')),
    )

  // The recipe detail owns the whole page, so it keeps its own back link.
  if (route.name === 'recipe') {
    const recipe = recipes.find((r) => r.id === route.id)
    if (loading) {
      return (
        <>
          <Nav current={route.name} />
          <p className="mx-auto max-w-5xl px-6 py-20 font-sans text-ink-faint">Laddar recept…</p>
        </>
      )
    }
    if (!recipe) {
      return (
        <>
        <Nav current={route.name} />
        <div className="mx-auto max-w-5xl px-6 py-20">
          <h1 className="wonk font-display text-3xl text-ink">Receptet finns inte</h1>
          <p className="mt-3 font-sans text-[0.9rem] text-ink-soft">
            Inget recept med id <code className="font-mono">{route.id}</code>.
          </p>
          <a
            href="#"
            className="mt-5 inline-block rounded-[14px] bg-accent px-5 py-3 font-sans font-semibold text-paper hover:opacity-90"
          >
            Till alla recept
          </a>
        </div>
        </>
      )
    }
    // Keyed so another recipe opens fresh (2 portions, no picker open), while a save keeps the state.
    return (
      <>
        <Nav current={route.name} />
        <RecipeDetail key={recipe.id} recipe={recipe} pantry={ingredients} onUpdated={upsert} onDeleted={drop} onIngredientSaved={saveIngredient} />
      </>
    )
  }

  const heading =
    route.name === 'ingredients'
      ? { title: 'Ingredienser', lead: 'Uppslagna en gång: Livsmedelsverket för råvaror, Willys för det som har en förpackning.' }
      : route.name === 'sortiment'
        ? { title: 'Sortiment', lead: 'Allt du kan lägga på inköpslistan, som delas med telefonen.' }
      : route.name === 'calculator'
        ? { title: 'Kalkylator', lead: 'Sätt ihop en ingredienslista och se kalorierna direkt.' }
        : route.name === 'weight'
          ? { title: 'Vikt', lead: 'En vägning per dag räcker. Dagsbudgeten räknas om från den senaste.' }
          : route.name === 'breakfast'
            ? { title: 'Frukost', lead: 'Kalorierna räknas medan du väljer.' }
            : route.name === 'plan'
            ? { title: 'Veckan', lead: 'Sju kvällar framåt. Efter klockan fem börjar veckan i morgon.' }
          : route.name === 'find'
            ? { title: 'Hitta recept', lead: 'Svenska recept från ICA, Arla, Köket med flera. Det du vill ha hamnar i en kö till Claude.' }
          : inArchive
            ? { title: 'Arkivet', lead: 'Recept du har lagt undan. Öppna ett och tryck Ta tillbaka.' }
          : null

  return (
    <div className="min-h-screen">
      <Nav current={route.name} />

      {heading && (
        <div className="mx-auto max-w-6xl px-6 pt-9 pb-2">
          <h1 className="wonk font-display text-[clamp(2.2rem,5vw,3rem)] leading-[1.02] font-semibold text-ink">
            {heading.title}
          </h1>
          <p className="mt-2 max-w-2xl font-sans text-[1rem] text-ink-soft">{heading.lead}</p>
        </div>
      )}

      {route.name === 'list' && !loading && (
        <div className="mx-auto max-w-6xl px-6 pt-9">
          <TonightPanel recipes={meals} dailyTarget={dailyTarget} />
        </div>
      )}

      {isList && !loading && listed.length > 0 && (
        <div className="mx-auto max-w-6xl px-6 pt-12">
          {route.name === 'list' && (
            <h2 className="wonk font-display text-[2.1rem] leading-tight font-semibold text-ink">Recept</h2>
          )}
          {range && (
            <p className="numerals mt-1 font-sans text-[0.9rem] text-ink-soft">
              {formatRecipeCount(listed.length)}{inArchive ? ' i arkivet' : ''}, {formatKcal(range.min)}–{formatKcal(range.max)} kcal per portion
              {dailyTarget !== null && latestWeighIn && (
                <>
                  {'. '}
                  <a href={WEIGHT_HREF} className="underline decoration-rule underline-offset-4 hover:text-accent">
                    Dagsbudget {formatKcal(dailyTarget)} kcal vid {String(latestWeighIn.kg).replace('.', ',')} kg
                  </a>
                </>
              )}
            </p>
          )}
        </div>
      )}

      <main className={`mx-auto max-w-6xl px-6 pb-24 ${isList ? 'pt-1' : 'pt-8'}`}>
        {error && (
          <p className="rounded-[16px] bg-over-soft px-4 py-3 font-sans text-[0.9rem] text-ink">
            Kunde inte hämta data: {error}
            <span className="mt-1 block text-[0.8rem] text-ink-soft">
              Kör <code className="font-mono">start.cmd</code> och ladda om sidan.
            </span>
          </p>
        )}

        {loading && <p className="font-sans text-[0.9rem] text-ink-faint">Laddar…</p>}

        {!loading && route.name === 'ingredients' && <IngredientGrid ingredients={ingredients} onChanged={reloadAll} />}
        {!loading && route.name === 'sortiment' && <SortimentView pantry={ingredients} />}
        {!loading && route.name === 'calculator' && <Calculator ingredients={ingredients} />}
        {!loading && route.name === 'plan' && <PlanView recipes={meals} pantry={ingredients} />}
        {!loading && route.name === 'find' && <FindView recipes={recipes} />}
        {!loading && route.name === 'breakfast' && <BreakfastView
            recipes={breakfasts}
            pantry={ingredients}
            onIngredientSaved={saveIngredient}
            onRecipeSaved={upsert}
          />}
        {!loading && route.name === 'weight' && weight && (
          <WeightView profile={weight.profile} log={weight.log} onChanged={setWeightLog} />
        )}

        {!loading && isList && (
          <>
            {/* Inside main, beside the list, so its sticky position holds while the list scrolls. */}
            {listed.length > 0 && (
              <FilterBar
                filters={filters}
                onChange={setFilters}
                tags={tags}
                kcalCeiling={ceiling}
                resultCount={visible.length}
                totalCount={listed.length}
              />
            )}
            {invalid.length > 0 && (
              <section className="mb-10 rounded-[16px] bg-ochre-soft px-4 py-3">
                <h2 className="font-sans text-[0.8rem] font-semibold text-ochre">
                  Underkända filer
                </h2>
                <ul className="mt-2 space-y-1 font-sans text-[0.85rem] text-ink-soft">
                  {invalid.map(({ file, error: message }) => (
                    <li key={file}>
                      <span className="font-mono text-[0.85rem] text-ink">{file}</span> — {message}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {recipes.length === 0 && !error && (
              <div className="max-w-md py-12">
                <h2 className="wonk font-display text-3xl text-ink">Tomt än så länge</h2>
                <p className="mt-3 font-sans text-[0.9rem] leading-relaxed text-ink-soft">
                  Be din AI-assistent om ett recept, så räknas näringsvärdena fram och sparas i{' '}
                  <code className="font-mono text-[0.85rem]">data/recipes/</code>. Under tiden
                  finns {ingredients.length} sparade{' '}
                  <a href={INGREDIENTS_HREF} className="text-accent underline underline-offset-4">
                    ingredienser
                  </a>{' '}
                  och en{' '}
                  <a href={CALCULATOR_HREF} className="text-accent underline underline-offset-4">
                    kalkylator
                  </a>{' '}
                  att räkna med.
                </p>
              </div>
            )}

            {inArchive && archived.length === 0 && (
              <div className="max-w-md py-12">
                <h2 className="wonk font-display text-3xl text-ink">Arkivet är tomt</h2>
                <p className="mt-3 font-sans text-[0.9rem] leading-relaxed text-ink-soft">
                  Arkivera ett recept från receptsidan när du har tröttnat på det. Det försvinner ur listan men går
                  att ta tillbaka härifrån.
                </p>
              </div>
            )}

            {listed.length > 0 && visible.length === 0 && (
              <div className="max-w-md py-12">
                <h2 className="wonk font-display text-3xl text-ink">Inga träffar</h2>
                <p className="mt-3 font-sans text-[0.9rem] leading-relaxed text-ink-soft">
                  Inget recept matchar filtren. Prova att höja kaloritaket eller rensa sökningen.
                </p>
                <button
                  type="button"
                  onClick={() => setFilters({ ...EMPTY_FILTERS, sort: filters.sort })}
                  className="mt-5 border-[1.5px] border-rule px-4 py-2 font-sans text-[0.8rem] text-ink transition-colors hover:border-accent"
                >
                  Rensa filter
                </button>
              </div>
            )}

            {visible.length > 0 && (
              <ul className="mt-6 grid grid-cols-1 gap-x-7 gap-y-11 sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((recipe, index) => (
                  <li key={recipe.id}>
                    <RecipeCard recipe={recipe} index={index} />
                  </li>
                ))}
              </ul>
            )}

            {route.name === 'list' && archived.length > 0 && (
              <p className="mt-16 border-t border-rule pt-4 font-sans text-[0.85rem] text-ink-faint">
                <a href={ARCHIVE_HREF} className="hover:text-accent">
                  Arkivet ({archived.length})
                </a>
              </p>
            )}
            {inArchive && (
              <p className="mt-16 border-t border-rule pt-4 font-sans text-[0.85rem] text-ink-faint">
                <a href="#" className="hover:text-accent">
                  Tillbaka till receptlistan
                </a>
              </p>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-rule">
        <div className="mx-auto max-w-6xl px-6 py-8">
          <p className="font-sans text-[0.8rem] text-ink-faint">
            Kalorier från Livsmedelsverket och Willys förpackningar, gram för gram. Foton från Pexels och Willys.
          </p>
        </div>
      </footer>
    </div>
  )
}
