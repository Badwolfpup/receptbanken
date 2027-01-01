import { useEffect, useMemo, useState } from 'react'
import { imageUrl, loadPlan, loadShelves, savePlanEntry, clearPlanEntry } from '../api.ts'
import { MEALS, mealOf, withMeal, type CatalogShelf, type Meal, type PantryIngredient, type Plan, type PlanEntry, type Recipe } from '../schema.ts'
import { askConfirm } from '../ask.ts'
import { onOutside } from '../outside.ts'
import { sideNote, withSide } from '../serving.ts'
import { formatKcal } from '../format.ts'
import { bandVerdict } from '../bands.ts'
import { useSettings } from '../settings.ts'
import { recipeHref } from '../routing.ts'
import { ShoppingListPanel } from './ShoppingListPanel.tsx'
import { ProductPicker, Thumb, type PickerOption } from './ProductPicker.tsx'
import { isBaking } from '../baking.ts'
import { RecipePreview } from './RecipePreview.tsx'
import type { ShoppingDay } from '../shoppingList.ts'
import { DAYS, WEEKDAYS, dateLabel, fromIso, isoLocal, weekdayIn, windowDays } from '../planDays.ts'
import { locale, say, word } from '../language.ts'
import { Working } from './Working.tsx'

type Props = {
  recipes: readonly Recipe[]
  /** Saved ingredients, for the shopping list's names and shop order. */
  pantry: readonly PantryIngredient[]
}

/** The tab's name, and the word for a row's time ("kvällar", "luncher"). */
const MEAL_NAME: Record<Meal, { tab: string; rows: string }> = {
  middag: { tab: say('Middag'), rows: say('kvällar') },
  lunch: { tab: say('Lunch'), rows: 'luncher' },
}

export function PlanView({ recipes, pantry }: Props) {
  const [plan, setPlan] = useState<Plan | null>(null)
  /**
   * Middag or Lunch (2026-12-05, the user: lunch now and then, a tab of its own; otherwise
   * the same). Every row, move and tick below is the chosen meal's; the shopping list is both.
   */
  const [meal, setMeal] = useState<Meal>('middag')
  const [error, setError] = useState<string | null>(null)
  const [savingDate, setSavingDate] = useState<string | null>(null)
  /** A move or a push down is being written, one day at a time. */
  const [moving, setMoving] = useState(false)
  /** For what a dish is eaten with, when the phone has swapped it (PlanEntry.side). */
  const [shelves, setShelves] = useState<CatalogShelf[]>([])
  /** The evening whose dish is being chosen in the overlay. */
  const [picking, setPicking] = useState<string | null>(null)
  /** A recipe opened with "Visa" in the picker, shown over it until Tillbaka or Välj. */
  const [previewing, setPreviewing] = useState<string | null>(null)
  const [previewSide, setPreviewSide] = useState<string>()
  /** The dish's title with the evening's side: "Kalops med ris och rödbetor". */
  const sideTitle = (recipe: Recipe, side: string | undefined): string =>
    withSide(recipe, side, { pantry, shelves }).title

  useEffect(() => {
    loadPlan().then(setPlan, (e: Error) => setError(e.message))
    loadShelves().then(setShelves, () => setShelves([]))
    return onOutside(() => void loadPlan().then(setPlan, () => undefined))
  }, [])

  // Archived recipes cannot be picked for a new evening, but an evening already
  // planned with one still shows it (byId below has every recipe).
  const sorted = useMemo(
    () => recipes.filter((r) => !r.meta.archived && !isBaking(r)).sort((a, b) => a.title.localeCompare(b.title, locale())),
    [recipes],
  )
  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes])

  /**
   * The overlay's cards: every dish that can be planned, with its photo and
   * kcal per portion. Its tags are the chips — without middag and lunch, the meals.
   * On the Lunch tab the dishes tagged lunch come first, a shelf of their own
   * ("Lunchrecept", then "Middagsrecept"; 2026-12-05, the user).
   */
  const pickerOptions: PickerOption[] = useMemo(
    () =>
      (meal === 'lunch'
        ? [...sorted.filter((r) => r.tags.includes('lunch')), ...sorted.filter((r) => !r.tags.includes('lunch'))]
        : sorted
      ).map((r) => {
        return {
          id: r.id,
          name: r.title,
          image: imageUrl(r),
          kcal: r.nutrition.perServing.kcal,
          per: say('per portion'),
          tags: r.tags.filter((t) => t !== 'middag' && t !== 'lunch'),
          ...(meal === 'lunch' ? { section: r.tags.includes('lunch') ? say('Lunchrecept') : say('Middagsrecept') } : {}),
        }
      }),
    [sorted, meal],
  )

  const now = new Date()
  const days = windowDays(now)
  const today = isoLocal(now)
  const tomorrow = isoLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
  const entriesOf = (m: Meal) =>
    new Map((plan?.entries ?? []).filter((e) => mealOf(e) === m).map((e) => [e.date, e]))
  const entryFor = entriesOf(meal)

  const planned = days.filter((d) => entryFor.has(d)).length
  /*
   * After the cut-off the seven planning days start tomorrow, but today stays on
   * top as "I kväll" until midnight, planned or not (2026-11-01, the user: a push
   * down from tonight emptied it, and the row vanished with it). It is not counted
   * in the seven: those are for planning ahead. The phone still shows tonight only
   * when it has a dish (tonightDate).
   */
  const tonight = days[0] !== today ? today : null
  const dinnerRows = tonight ? [tonight, ...days] : days
  // A lunch has no "I kväll": after the cut-off today's lunch is past.
  const rowsOf = (m: Meal) => (m === 'middag' ? dinnerRows : days)
  const rows = rowsOf(meal)
  const history = (plan?.entries ?? []).filter((e) => e.date < today && mealOf(e) === meal).reverse()

  /*
   * The Handla tick and the portions are stored on the plan entry, shared with the
   * phone: a day shopped for there stays unticked here. Portions not set are
   * those in Inställningar.
   */
  const { portions: usual } = useSettings()
  const save = async (entry: PlanEntry) => {
    setError(null)
    try {
      setPlan(await savePlanEntry(entry))
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const shopping = (date: string) => entryFor.get(date)?.shop !== false
  const setShopping = (date: string, on: boolean) => {
    const entry = entryFor.get(date)
    if (!entry) return
    const { shop: _, ...rest } = entry
    void save(on ? rest : { ...rest, shop: false })
  }
  const portionsOn = (date: string) => entryFor.get(date)?.portions ?? usual
  const setPortions = async (date: string, n: number) => {
    const entry = entryFor.get(date)
    if (!entry || n < 1 || n > 20) return
    await save({ ...entry, portions: n })
  }
  // The shopping list is both meals' ticked dishes, whichever tab is open.
  const shoppingDays: ShoppingDay[] = MEALS.flatMap((m) => {
    const entries = entriesOf(m)
    return rowsOf(m).flatMap((date) => {
      const entry = entries.get(date)
      const recipe = byId.get(entry?.recipeId ?? '')
      return entry && recipe && entry.shop !== false
        ? [{ recipe: withSide(recipe, entry.side, { pantry, shelves }), portions: entry.portions ?? usual }]
        : []
    })
  })

  /*
   * Moving dishes between evenings (2026-11-01, the user): ↑ and ↓ swap an evening with
   * the one above or below. "Skjut ner" makes this evening empty and pushes it and every
   * evening after it one step down — for a day eaten out, or a week planned a day too
   * early; what was on the last evening falls off. "Dra upp" is the way back: this
   * evening's dish and every one after it move one step up, onto the evening above (2026-12-30, the user: until
   * then the one pressed was dropped and the empty evening above stayed empty). On an empty evening the later ones
   * move up onto it.
   * Either asks first when a dish would be lost. A dish keeps its portions, side and
   * Handla tick when it moves, as on the phone.
   * Written day by day through the same PUT and DELETE as everything else here.
   */
  const rearrange = async (moves: [date: string, entry: PlanEntry | undefined][]) => {
    setMoving(true)
    setError(null)
    try {
      let next = plan
      for (const [date, entry] of moves) {
        if (entry) next = await savePlanEntry({ ...entry, date })
        else if (entryFor.has(date)) next = await clearPlanEntry(date, meal)
      }
      if (next) setPlan(next)
    } catch (e) {
      setError((e as Error).message)
      // Part of the moves may have been written; show what the plan is now.
      loadPlan().then(setPlan, () => undefined)
    } finally {
      setMoving(false)
    }
  }
  const swap = (i: number, j: number) =>
    void rearrange([
      [rows[j]!, entryFor.get(rows[i]!)],
      [rows[i]!, entryFor.get(rows[j]!)],
    ])
  /** The day and dish a push down or a pull up would drop, as words for the question. */
  const lostAt = (date: string): string | null => {
    const entry = entryFor.get(date)
    return entry ? say('{0} på {1} {2}', entry.title, weekdayIn(date), dateLabel(date)) : null
  }
  const pushDown = async (i: number) => {
    const lost = lostAt(rows[rows.length - 1]!)
    if (lost && !(await askConfirm(say('Flytta ner allt?'), say('{0} försvinner, eftersom allt flyttas ett steg ner.', lost), say('Flytta ner')))) return
    const moves: [string, PlanEntry | undefined][] = []
    for (let at = rows.length - 1; at > i; at--) moves.push([rows[at]!, entryFor.get(rows[at - 1]!)])
    moves.push([rows[i]!, undefined])
    void rearrange(moves)
  }
  /** The evening that is filled by a pull up from row i: the one above, or this one when it is empty itself. */
  const pullOnto = (i: number) => (entryFor.has(rows[i]!) ? i - 1 : i)
  const pullUp = async (from: number) => {
    const i = pullOnto(from)
    const lost = lostAt(rows[i]!)
    if (lost && !(await askConfirm(say('Flytta upp allt?'), say('{0} försvinner, eftersom allt under flyttas ett steg upp.', lost), say('Flytta upp')))) return
    const moves: [string, PlanEntry | undefined][] = []
    for (let at = i; at < rows.length - 1; at++) moves.push([rows[at]!, entryFor.get(rows[at + 1]!)])
    moves.push([rows[rows.length - 1]!, undefined])
    void rearrange(moves)
  }
  /** Whether a push down from row i would move anything: some evening from i on is planned. */
  const anyFrom = (i: number) => rows.slice(i).some((d) => entryFor.has(d))
  /** Whether a pull up onto row i would move anything: some evening after i is planned. */
  const anyAfter = (i: number) => rows.slice(i + 1).some((d) => entryFor.has(d))

  const choose = async (date: string, recipeId: string) => {
    setSavingDate(date)
    setError(null)
    try {
      if (recipeId === '') {
        setPlan(await clearPlanEntry(date, meal))
      } else {
        const recipe = byId.get(recipeId)
        if (!recipe) return
        setPlan(await savePlanEntry(withMeal({ date, recipeId, title: recipe.title }, meal)))
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSavingDate(null)
    }
  }

  if (!plan) {
    return error ? (
      <p className="font-sans text-[0.9rem] text-over">{say('Kunde inte hämta Veckan: {0}', error)}</p>
    ) : (
      <p className="font-sans text-[0.9rem] text-ink-faint"><Working>{say('Laddar…')}</Working></p>
    )
  }

  return (
    <div className="max-w-4xl">
      <div className="mb-4 flex gap-1" role="tablist" aria-label={say('Måltid')}>
        {MEALS.map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={meal === m}
            onClick={() => {
              setMeal(m)
              setPicking(null)
            }}
            className={`rounded-full px-4 py-1.5 font-sans text-[0.95rem] transition-colors ${
              meal === m ? 'bg-accent font-semibold text-paper' : 'text-ink-soft hover:bg-sunk hover:text-ink'
            }`}
          >
            {MEAL_NAME[m].tab}
          </button>
        ))}
      </div>
      {planned === 0 ? (
        <p className="font-sans text-[1.05rem] text-ink">{meal === 'lunch' ? say('Inga luncher valda än.') : say('Inga middagar valda än.')} {recipes.length === 0 && say('Du väljer bland dina recept, så lägg till ett först.')}</p>
      ) : <p className="numerals font-sans text-[0.95rem] text-ink-soft">
        <span className="text-[1.6rem] font-bold text-teal">{planned}</span>
        <span className="text-ink-faint"> / {DAYS}</span>{say(' {0} planerade', MEAL_NAME[meal].rows)}
        {planned < DAYS && (
          <span className="text-ink-faint">{say('. {0} tomma, behövs det något nytt?', DAYS - planned)}</span>
        )}
      </p>}

      {error && (
        <p className="mt-4 rounded-[16px] bg-accent-soft px-4 py-2 font-sans text-[0.85rem] text-ink">
          {say('Kunde inte spara: {0}', error)}
        </p>
      )}

      <ol className="mt-4 flex flex-col gap-2.5">
        {rows.map((date, index) => {
          const entry = entryFor.get(date)
          const recipe = entry ? byId.get(entry.recipeId) : undefined
          const weekday = WEEKDAYS[fromIso(date).getDay()]!
          const relative =
            date === tonight ? say('I kväll') : date === today ? say('I dag') : date === tomorrow ? say('I morgon') : null
          return (
            <li
              key={date}
              className={`grid grid-cols-[3.5rem_6.5rem_1fr] items-center gap-x-3 gap-y-2 rounded-[20px] py-3 pr-4 pl-2 sm:grid-cols-[3.5rem_7.5rem_1fr_15.5rem] ${
                date === tonight ? 'bg-accent-soft shadow-[0_0_0_1.5px_var(--salvia)]' : recipe ? 'bg-raised shadow-[0_0_0_1px_var(--rule)]' : ''
              }`}
            >
              <MoveButtons
                day={`${weekday} ${dateLabel(date)}`}
                disabled={moving || savingDate !== null}
                onUp={entry && index > 0 ? () => swap(index, index - 1) : undefined}
                onDown={entry && index < rows.length - 1 ? () => swap(index, index + 1) : undefined}
                onPush={anyFrom(index) && index < rows.length - 1 ? () => void pushDown(index) : undefined}
                onPull={pullOnto(index) >= 0 && anyAfter(pullOnto(index)) ? () => void pullUp(index) : undefined}
              />
              <div>
                <p className="font-sans text-[0.95rem] font-semibold text-ink">{relative ?? weekday}</p>
                <p className="font-sans text-[0.85rem] text-ink-faint">
                  {relative ? `${weekday} ${dateLabel(date)}` : dateLabel(date)}
                </p>
              </div>

              {recipe ? (
                // A planned evening: the dish opens to read (the preview from the picker,
                // without "Välj"); "Byt" opens the picker.
                <div className="flex w-full min-w-0 items-center rounded-[14px] p-1 transition-colors hover:bg-sunk/60">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewSide(entry?.side)
                      setPreviewing(recipe.id)
                    }}
                    title={say('Visa {0}', recipe.title)}
                    className="group/card flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <Thumb
                      image={imageUrl(recipe)}
                      alt={recipe.title}
                      className="w-12 shrink-0"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-sans text-[0.98rem] font-medium text-ink group-hover/card:text-accent">
                        {sideTitle(recipe, entry?.side)}
                      </span>
                      {/* A title that names its base says the chosen side itself; the note is for the rest. */}
                      {sideTitle(recipe, entry?.side) === recipe.title && sideNote(entry?.side, { pantry, shelves }) && (
                        <span className="block font-sans text-[0.8rem] text-ink-faint">
                          {sideNote(entry?.side, { pantry, shelves })}
                        </span>
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPicking(date)}
                    disabled={savingDate === date}
                    aria-label={say('Byt {0} {1} {2}', word(meal), weekday, dateLabel(date))}
                    className="shrink-0 px-2 py-1 font-sans text-[0.8rem] text-ink-faint hover:text-accent disabled:opacity-50"
                  >
                    {say('Byt')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void choose(date, '')}
                    disabled={savingDate === date}
                    aria-label={say('Ta bort {0} {1} {2}', word(meal), weekday, dateLabel(date))}
                    className="shrink-0 px-2 py-1 font-sans text-[0.8rem] text-ink-faint hover:text-accent disabled:opacity-50"
                  >
                    {say('Ta bort¦ur veckan')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPicking(date)}
                  disabled={savingDate === date}
                  aria-label={`${MEAL_NAME[meal].tab} ${weekday} ${dateLabel(date)}`}
                  className={`group/card flex w-full min-w-0 items-center gap-3 rounded-[14px] border-[1.5px] p-1.5 text-left transition-colors disabled:opacity-50 ${
                    entry ? 'border-rule hover:border-accent' : 'border-dashed border-rule hover:border-accent'
                  }`}
                >
                  <span className="aspect-square w-12 shrink-0 rounded-[10px] bg-sunk" aria-hidden="true" />
                  <span className={`min-w-0 flex-1 truncate font-sans text-[0.98rem] group-hover/card:text-accent ${entry ? 'text-ink' : 'text-ink-faint'}`}>
                    {entry ? say('{0} (borttaget)', entry.title) : say('Välj rätt…')}
                  </span>
                  <span className="shrink-0 pr-1 font-sans text-[0.8rem] text-ink-faint group-hover/card:text-accent">
                    {entry ? say('Byt') : say('Välj')}
                  </span>
                </button>
              )}

              <div className="col-span-3 flex items-center gap-4 sm:col-span-1 sm:justify-end">
                {recipe && (
                  <>
                    <span className="flex items-center gap-1.5 font-sans text-[0.8rem] text-ink-soft">
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={shopping(date)}
                          onChange={(e) => setShopping(date, e.target.checked)}
                          className="accent-accent"
                        />
                        {say('Handla¦en dag')}
                      </label>
                      {shopping(date) && (
                        <span className="flex items-center overflow-hidden rounded-full border-[1.5px] border-rule">
                          <button
                            type="button"
                            onClick={() => void setPortions(date, portionsOn(date) - 1)}
                            disabled={portionsOn(date) <= 1}
                            aria-label={say('Färre portioner {0}', weekday)}
                            className="rounded-none px-2 text-ink-soft hover:bg-accent-soft hover:text-ink"
                          >
                            −
                          </button>
                          <span className="numerals w-5 text-center text-ink" title={say('portioner')}>
                            {portionsOn(date)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void setPortions(date, portionsOn(date) + 1)}
                            aria-label={say('Fler portioner {0}', weekday)}
                            className="rounded-none px-2 text-ink-soft hover:bg-accent-soft hover:text-ink"
                          >
                            +
                          </button>
                        </span>
                      )}
                    </span>
                    <span
                      className={`numerals whitespace-nowrap font-sans text-[0.85rem] ${
                        bandVerdict(recipe.nutrition.perServing.kcal) === 'over' ? 'text-over' : 'text-teal'
                      }`}
                    >
                      {say('{0} kcal', formatKcal(recipe.nutrition.perServing.kcal))}
                    </span>
                    <a
                      href={recipeHref(recipe.id)}
                      className="font-sans text-[0.8rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent"
                    >
                      {say('Recept¦ett')}
                    </a>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      {picking && (
        <ProductPicker
          title={`${MEAL_NAME[meal].tab} ${weekdayIn(picking)} ${dateLabel(picking)}`}
          options={pickerOptions}
          selected={entryFor.get(picking)?.recipeId ?? null}
          none={{
            label: say('Ingen rätt'),
            selected: !entryFor.has(picking),
            onSelect: () => {
              setPicking(null)
              if (entryFor.has(picking)) void choose(picking, '')
            },
          }}
          onSelect={(id) => {
            setPicking(null)
            if (id !== entryFor.get(picking)?.recipeId) void choose(picking, id)
          }}
          onPreview={setPreviewing}
          onClose={() => setPicking(null)}
        />
      )}
      {previewing && byId.get(previewing) && (
        <RecipePreview
          // A planned evening is shown with what it is eaten with that evening.
          recipe={withSide(byId.get(previewing)!, picking ? undefined : previewSide, { pantry, shelves })}
          pantry={pantry}
          shelves={shelves}
          onBack={() => setPreviewing(null)}
          // From the picker it can be chosen; from a planned evening it already is.
          onChoose={
            picking
              ? () => {
                  setPreviewing(null)
                  setPicking(null)
                  if (previewing !== entryFor.get(picking)?.recipeId) void choose(picking, previewing)
                }
              : undefined
          }
        />
      )}

      <ShoppingListPanel days={shoppingDays} pantry={pantry} shelves={shelves} />

      {history.length > 0 && (
        <details className="mt-12">
          <summary className="cursor-pointer font-sans text-[0.8rem] text-ink-faint hover:text-ink">
            {say('Tidigare ({0})', history.length)}
          </summary>
          <ul className="mt-4 space-y-2">
            {history.map((e) => {
              const recipe = byId.get(e.recipeId)
              return (
                <li key={e.date} className="flex gap-4 font-sans text-[0.88rem]">
                  <span className="numerals w-36 shrink-0 text-ink-faint">
                    {WEEKDAYS[fromIso(e.date).getDay()]} {dateLabel(e.date)}
                  </span>
                  {recipe ? (
                    <a href={recipeHref(recipe.id)} className="text-ink hover:text-accent">
                      {recipe.title}
                    </a>
                  ) : (
                    <span className="text-ink-soft">{say('{0} (borttaget)', e.title)}</span>
                  )}
                </li>
              )
            })}
          </ul>
        </details>
      )}
    </div>
  )
}

/**
 * Two pairs beside an evening: ↑ and ↓ swap it with its neighbour; "Dra upp" and "Skjut ner"
 * move the whole rest of the week one step. A button that would do nothing is an empty space.
 */
function MoveButtons({
  day,
  disabled,
  onUp,
  onDown,
  onPush,
  onPull,
}: {
  day: string
  disabled: boolean
  onUp?: () => void
  onDown?: () => void
  /** Empty this evening and push it and the rest one step down. */
  onPush?: () => void
  /** Pull this evening's dish and the rest one step up. */
  onPull?: () => void
}) {
  const button = (label: string, title: string, onClick: (() => void) | undefined, path: string) =>
    onClick ? (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        title={title}
        className="flex h-7 w-7 items-center justify-center rounded-full text-ink-faint transition-colors hover:bg-sunk hover:text-ink disabled:opacity-40"
      >
        <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={path} />
        </svg>
      </button>
    ) : (
      <span className="h-7 w-7" aria-hidden="true" />
    )
  return (
    <div className="grid grid-cols-2 place-items-center">
      {button(say('Flytta upp {0}', day), say('Byt plats med dagen ovanför'), onUp, 'M5 12l5-5 5 5')}
      {button(
        say('Dra upp: flytta {0} och resten ett steg upp', day),
        say('Dra upp: den här och alla dagar efter flyttas ett steg upp'),
        onPull,
        'M10 16V7M6 10.5l4-4 4 4M5 3.5h10',
      )}
      {button(say('Flytta ner {0}', day), say('Byt plats med dagen nedanför'), onDown, 'M5 8l5 5 5-5')}
      {button(
        say('Skjut ner: tom dag {0}, flytta resten ett steg ner', day),
        say('Skjut ner: tom dag här, den här och alla dagar efter flyttas ett steg ner'),
        onPush,
        'M10 4v9M6 9.5l4 4 4-4M5 16.5h10',
      )}
    </div>
  )
}
