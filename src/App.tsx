import { useEffect, useMemo, useState } from 'react'
import { loadRecipes, loadIngredients, loadWeight, type WeightData } from './api.ts'
import { clipsOn } from './clipsOn.ts'
import { dailyTargetKcal, hasClips } from './schema.ts'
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
import { GoodsView } from './components/GoodsView.tsx'
import { Calculator } from './components/Calculator.tsx'
import { WeightView } from './components/WeightView.tsx'
import { PlanView } from './components/PlanView.tsx'
import { BreakfastView } from './components/BreakfastView.tsx'
import { SettingsView } from './components/SettingsView.tsx'
import { ImportView } from './components/ImportView.tsx'
import { AiBar, AiView } from './components/AiView.tsx'
import { KeyGuide, NoAi } from './components/ConnectAi.tsx'
import { EmptyBox, EMPTY_BUTTON } from './components/EmptyBox.tsx'
import { FindView } from './components/FindView.tsx'
import { WriteView } from './components/WriteView.tsx'
import { aiOn, onBreakfastPage } from './aiOn.ts'
import { isBaking } from './baking.ts'
import { BAKNING, MAT } from './components/BakingFields.tsx'
import { TonightPanel } from './components/TonightPanel.tsx'
import { Shell } from './components/Shell.tsx'
import { FirstRun } from './components/FirstRun.tsx'
import { ProfileForm } from './components/ProfileForm.tsx'
import { AskHost } from './components/AskHost.tsx'
import { ChangeHost } from './components/ChangeRecipe.tsx'
import { CookHost } from './components/CookHost.tsx'
import { isFirstTime, loadSettings } from './settings.ts'
import { onOutside } from './outside.ts'
import { useRoute, FIND_HREF, WEIGHT_HREF, ARCHIVE_HREF, type Route } from './routing.ts'
import { locale, say, shownNumber } from './language.ts'
import { tablesNamed } from './shops.ts'
import { Working } from './components/Working.tsx'

/** Every view in the same frame, with the app's own question box over it. */
export function App() {
  const route = useRoute()
  // Read before anything is drawn: the calories are judged by them, and a new bank begins with its own page.
  const [ready, setReady] = useState(false)
  useEffect(() => void loadSettings().then(() => setReady(true)), [])
  if (!ready) return <Shell current={null}>{null}</Shell>
  if (isFirstTime()) {
    return (
      <Shell current={null}>
        <FirstRun />
        <AskHost />
      </Shell>
    )
  }
  return (
    <Shell current={route.name === 'import' || route.name === 'write' || route.name === 'ai' ? 'find' : route.name === 'connect' ? 'settings' : route.name}>
      <View route={route} />
      <CookHost />
      {route.name !== 'ai' && <AiBar />}
      <ChangeHost />
      <AskHost />
    </Shell>
  )
}

/** One page of the program, without its frame: the phone app shows them too (mobile/App.tsx). */
export function View({ route }: { route: Route }) {
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [ingredients, setIngredients] = useState<PantryIngredient[]>([])
  const [invalid, setInvalid] = useState<{ file: string; error: string }[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [weight, setWeight] = useState<WeightData | null>(null)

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
    weight?.profile && latestWeighIn
      ? dailyTargetKcal(weight.profile, latestWeighIn.kg, latestWeighIn.date)
      : null

  const [editProfile, setEditProfile] = useState(false)
  const setWeightLog = (log: WeightLog) =>
    setWeight((prev) => (prev ? { ...prev, log } : prev))

  // Breakfasts live in their own tab; the main list, its tag chips and the
  // dinner plan are for meals.
  const meals = useMemo(() => recipes.filter((r) => !onBreakfastPage(r)), [recipes])
  const breakfasts = useMemo(() => recipes.filter((r) => onBreakfastPage(r) && !r.meta.archived), [recipes])
  // Archived recipes are the same list with the same filters, just on their own page.
  const archived = useMemo(() => meals.filter((r) => r.meta.archived), [meals])
  const inArchive = route.name === 'archive'
  // Mat and Bakning och dessert are a list each (2026-12-29, the user); in the archive they lie together.
  const [baking, setBaking] = useState(false)
  const showKind = (next: boolean) => {
    setBaking(next)
    setFilters({ ...EMPTY_FILTERS, query: filters.query, ...(next ? { sort: 'title' as const } : {}) })
  }
  const kinds = useMemo(() => {
    const current = meals.filter((r) => !r.meta.archived)
    return { mat: current.filter((r) => !isBaking(r)), bakning: current.filter(isBaking) }
  }, [meals])
  const listed = inArchive ? archived : baking ? kinds.bakning : kinds.mat
  const isList = route.name === 'list' || inArchive

  const tags = useMemo(() => collectTags(listed), [listed])
  const ceiling = useMemo(() => kcalCeiling(listed), [listed])
  const range = useMemo(() => kcalRange(listed.filter((r) => !isBaking(r))), [listed])
  // A search finds a row by its saved ingredient's other names too: "köttfärs" finds Blandfärs 50/50.
  const aliasesOf = useMemo(() => {
    const byId = new Map(ingredients.map((p) => [`${p.fdcDataType}:${p.fdcId}`, p.aliases]))
    return (i: Ingredient) => byId.get(`${i.fdcDataType}:${i.fdcId}`) ?? []
  }, [ingredients])
  const visible = useMemo(() => applyFilters(listed, filters, aliasesOf), [listed, filters, aliasesOf])
  /** Searched for in one list and found in the other. */
  const elsewhere =
    route.name === 'list' && visible.length === 0 && filters.query.trim()
      ? applyFilters(baking ? kinds.mat : kinds.bakning, { ...EMPTY_FILTERS, query: filters.query }, aliasesOf).length
      : 0
  // Back from a cake's own page is to the cakes.
  const opened = route.name === 'recipe' ? recipes.find((r) => r.id === route.id) : undefined
  if (opened && !opened.meta.archived && !onBreakfastPage(opened) && isBaking(opened) !== baking) {
    setBaking(!baking)
    setFilters({ ...EMPTY_FILTERS, ...(baking ? {} : { sort: 'title' as const }) })
  }

  const upsert = (updated: Recipe) =>
    setRecipes((all) => all.map((r) => (r.id === updated.id ? updated : r)))
  const drop = (id: string) => setRecipes((all) => all.filter((r) => r.id !== id))
  /** A product was replaced in every recipe on disk: take both lists afresh. */
  const reloadAll = async () => {
    const [recipeResult, pantry, weightData] = await Promise.all([loadRecipes(), loadIngredients(), loadWeight()])
    // One that has not changed stays the same object: an open recipe page drops its unsaved changes for a new one.
    setRecipes((before) => {
      const had = new Map(before.map((r) => [r.id, r]))
      return recipeResult.recipes.map((r) => (JSON.stringify(had.get(r.id)) === JSON.stringify(r) ? had.get(r.id)! : r))
    })
    setInvalid(recipeResult.invalid)
    setIngredients(pantry)
    setWeight(weightData)
  }
  useEffect(
    () =>
      onOutside((paths) => {
        if (paths && !paths.some((p) => /^data\/(recipes|ingredients|weight|profile)/.test(p))) return
        void reloadAll().catch((e: Error) => setError(e.message))
      }),
    [],
  )
  /** A product picked from a katalog shelf was saved; keep the list alphabetical, as the server sends it. */
  const saveIngredient = (entry: PantryIngredient) =>
    setIngredients((all) =>
      [...all.filter((i) => i.id !== entry.id), entry].sort((a, b) => a.name.localeCompare(b.name, locale())),
    )

  // The recipe detail owns the whole page, so it keeps its own back link.
  if (route.name === 'recipe') {
    const recipe = opened
    if (loading) {
      return <p className="mx-auto max-w-5xl px-6 py-20 font-sans text-ink-faint"><Working>{say('Laddar recept…')}</Working></p>
    }
    if (!recipe) {
      return (
        <div className="mx-auto max-w-5xl px-6 py-20">
          <h1 className="wonk font-display text-3xl text-ink">{say('Receptet finns inte')}</h1>
          <p className="mt-3 font-sans text-[0.9rem] text-ink-soft">
            {say('Det receptet finns inte: ')}<code className="font-mono">{route.id}</code>.
          </p>
          <a
            href="#"
            className="mt-5 inline-block rounded-[14px] bg-accent px-5 py-3 font-sans font-semibold text-paper hover:opacity-90"
          >
            {say('Till alla recept')}
          </a>
        </div>
      )
    }
    // Keyed so another recipe opens fresh (2 portions, no picker open), while a save keeps the state.
    return (
      <RecipeDetail key={recipe.id} recipe={recipe} pantry={ingredients} onUpdated={upsert} onDeleted={drop} onIngredientSaved={saveIngredient} />
    )
  }

  const heading =
    route.name === 'goods'
      ? { title: say('Varor'), lead: say('Allt som finns att laga av och att köpa.') }
      : route.name === 'calculator'
        ? { title: say('Kalkylator'), lead: say('Sätt ihop en ingredienslista och se kalorierna direkt.') }
        : route.name === 'weight'
          ? { title: say('Vikt'), lead: say('En vägning per dag räcker. Dagsbudgeten räknas om från den senaste.') }
          : route.name === 'breakfast'
            ? { title: say('Frukost'), lead: say('Välj vad du äter till frukost, så räknas kalorierna ut direkt.') }
            : route.name === 'plan'
            ? { title: say('Veckan'), lead: say('Sju kvällar framåt. Efter klockan fem börjar den i morgon.') }
          : route.name === 'find'
            ? { title: say('Hitta recept'), lead: '' }
          : route.name === 'import'
            ? { title: say('Lägg till recept'), lead: '' }
          : route.name === 'ai'
            ? { title: say('Lägg till med AI'), lead: '' }
          : route.name === 'write'
            ? { title: route.slug === null ? say('Skriv recept') : say('Ändra texten'), lead: '' }
          : route.name === 'settings'
            ? { title: say('Inställningar'), lead: '' }
          : inArchive
            ? { title: say('Arkivet'), lead: archived.length === 0 ? say('Här hamnar recept du har tröttnat på. Tryck på Arkivera på receptets sida, så försvinner det ur listan. Du kan ta tillbaka det när du vill.') : say('Recept du har lagt undan. Öppna ett och tryck Ta tillbaka.') }
          : recipes.length === 0 && !loading && !error
            ? { title: say('Recept'), lead: '' }
          : null

  return (
    <div>
      {heading && (
        <div className="mx-auto max-w-6xl px-6 pt-9 pb-2">
          <h1 className="wonk font-display text-[clamp(2.2rem,5vw,3rem)] leading-[1.02] font-semibold text-ink">
            {heading.title}
          </h1>
          {heading.lead && <p className="mt-2 max-w-2xl font-sans text-[1rem] text-ink-soft">{heading.lead}</p>}
        </div>
      )}

      {route.name === 'list' && !loading && recipes.length > 0 && (
        <div className="mx-auto max-w-6xl px-6 pt-9">
          <TonightPanel recipes={meals} dailyTarget={dailyTarget} />
        </div>
      )}

      {isList && !loading && (listed.length > 0 || kinds.mat.length + kinds.bakning.length > 0) && (
        <div className="mx-auto max-w-6xl px-6 pt-12">
          {route.name === 'list' && (
            <>
              <h2 className="wonk font-display text-[2.1rem] leading-tight font-semibold text-ink">{say('Recept')}</h2>
              <div role="tablist" aria-label={say('Sorts recept')} className="mt-3 flex flex-wrap gap-2">
                {[false, true].map((b) => (
                  <button
                    key={String(b)}
                    type="button"
                    role="tab"
                    aria-selected={baking === b}
                    onClick={() => baking !== b && showKind(b)}
                    className={`min-h-11 rounded-[14px] px-5 font-sans text-[1.05rem] font-semibold ${baking === b ? 'bg-accent text-paper' : 'bg-accent-soft text-ink hover:bg-salvia/50'}`}
                  >
                    {b ? BAKNING : MAT} <span className="numerals ml-1 font-normal opacity-75">{(b ? kinds.bakning : kinds.mat).length}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          {range && (
            <p className="numerals mt-3 font-sans text-[0.9rem] text-ink-soft">
              {say('{0}{1}, {2}–{3} kcal per portion', formatRecipeCount(listed.length), inArchive ? say(' i arkivet') : '', formatKcal(range.min), formatKcal(range.max))}
              {dailyTarget !== null && latestWeighIn && (
                <>
                  {'. '}
                  <a href={WEIGHT_HREF} className="underline decoration-rule underline-offset-4 hover:text-accent">
                    {say('Dagsbudget {0} kcal vid {1}', formatKcal(dailyTarget), `${shownNumber(latestWeighIn.kg)} kg`)}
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
            {say('Kunde inte hämta data: {0}', error)}
            <span className="mt-1 block text-[0.8rem] text-ink-soft">
              {say('Stäng Receptbanken och öppna den igen.')}
            </span>
          </p>
        )}

        {loading && <p className="font-sans text-[0.9rem] text-ink-faint"><Working>{say('Laddar…')}</Working></p>}

        {!loading && route.name === 'goods' && <GoodsView pantry={ingredients} category={route.category} onChanged={reloadAll} />}
        {!loading && route.name === 'connect' && (aiOn ? <KeyGuide /> : <NoAi />)}
        {!loading && route.name === 'calculator' && <Calculator ingredients={ingredients} onChanged={reloadAll} />}
        {!loading && route.name === 'plan' && <PlanView recipes={meals} pantry={ingredients} />}
        {!loading && route.name === 'settings' && <SettingsView pantry={ingredients} />}
        {!loading && route.name === 'import' && <ImportView key={route.slug} slug={route.slug} pantry={ingredients} onAdded={reloadAll} onIngredientSaved={saveIngredient} />}
        {!loading && route.name === 'ai' && <AiView key={route.slug ?? ''} slug={route.slug} />}
        {!loading && route.name === 'write' && <WriteView key={route.slug ?? ''} slug={route.slug} pantry={ingredients} onIngredientSaved={saveIngredient} />}
        {!loading && route.name === 'find' && <FindView recipes={recipes} />}
        {!loading && route.name === 'breakfast' && <BreakfastView
            recipes={breakfasts}
            pantry={ingredients}
            onIngredientSaved={saveIngredient}
            onRecipeSaved={upsert}
          />}
        {!loading && route.name === 'weight' && weight && (
          <>
            {(!weight.profile || editProfile) && (
              <ProfileForm
                profile={weight.profile}
                onSaved={(profile) => {
                  setWeight({ ...weight, profile })
                  setEditProfile(false)
                }}
                onCancel={weight.profile ? () => setEditProfile(false) : undefined}
              />
            )}
            <WeightView profile={weight.profile} log={weight.log} onChanged={setWeightLog} onEditProfile={() => setEditProfile(true)} />
          </>
        )}

        {!loading && isList && (
          <>
            {/* Inside main, beside the list, so its sticky position holds while the list scrolls. */}
            {listed.length > 0 && (
              <FilterBar
                filters={filters}
                onChange={setFilters}
                tags={tags}
                clipCount={clipsOn ? listed.filter(hasClips).length : 0}
                kcalCeiling={ceiling}
                calories={!baking || inArchive}
                resultCount={visible.length}
                totalCount={listed.length}
              />
            )}
            {invalid.length > 0 && (
              <section className="mb-10 rounded-[16px] bg-ochre-soft px-4 py-3">
                <h2 className="font-sans text-[0.8rem] font-semibold text-ochre">
                  {say('Filer som inte gick att läsa')}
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

            {route.name === 'list' && recipes.length === 0 && !error && (
              <EmptyBox title={say('Här är tomt än')}>
                <p>{say('Lägg till ditt första recept. Du kan söka, klistra in en adress eller skriva ett eget.')}</p>
                {aiOn && <p className="text-ink-soft">{say('Du kan också fota det eller klistra in texten, så gör AI:n klart det.')}</p>}
                <a href={FIND_HREF} className={EMPTY_BUTTON}>{say('Lägg till ett recept')}</a>
              </EmptyBox>
            )}

            {route.name === 'list' && baking && recipes.length > 0 && kinds.bakning.length === 0 && (
              <div className="max-w-md py-12">
                <h2 className="wonk font-display text-3xl text-ink">{say('Inget bakat än')}</h2>
                <p className="mt-3 font-sans text-[1rem] leading-relaxed text-ink-soft">
                  {say('Lägg till ett under ')}
                  <a href={FIND_HREF} className="text-accent underline underline-offset-4">
                    {say('Hitta recept')}
                  </a>
                  {say('. Ligger något fel går det att flytta längst ner på receptets sida.')}
                </p>
              </div>
            )}

            {listed.length > 0 && visible.length === 0 && (
              <div className="max-w-md py-12">
                <h2 className="wonk font-display text-3xl text-ink">{say('Inga träffar')}</h2>
                <p className="mt-3 font-sans text-[0.9rem] leading-relaxed text-ink-soft">
                  {say('Inget recept matchar filtren. {0}', baking ? say('Prova att rensa sökningen.') : say('Prova att höja kaloritaket eller rensa sökningen.'))}
                </p>
                {elsewhere > 0 && (
                  <button type="button" onClick={() => showKind(!baking)} className="mt-5 block rounded-[14px] bg-accent px-5 py-3 font-sans text-[1rem] font-semibold text-paper hover:opacity-90">
                    {say('Visa {0} under {1}', elsewhere, baking ? MAT : BAKNING)}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFilters({ ...EMPTY_FILTERS, sort: filters.sort })}
                  className="mt-5 border-[1.5px] border-rule px-4 py-2 font-sans text-[0.8rem] text-ink transition-colors hover:border-accent"
                >
                  {say('Rensa filter')}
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
                  {say('Arkivet ({0})', archived.length)}
                </a>
              </p>
            )}
            {inArchive && (
              <p className="mt-16 border-t border-rule pt-4 font-sans text-[0.85rem] text-ink-faint">
                <a href="#" className="hover:text-accent">
                  {say('Tillbaka till receptlistan')}
                </a>
              </p>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-rule">
        <div className="mx-auto max-w-6xl px-6 py-8">
          <p className="font-sans text-[0.8rem] text-ink-faint">
            {say('Kalorierna kommer från {0} och från förpackningarna. Foton från Pexels och Wikipedia.', tablesNamed())}
          </p>
        </div>
      </footer>
    </div>
  )
}
