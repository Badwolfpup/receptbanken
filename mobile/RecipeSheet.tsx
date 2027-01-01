import { amountText } from '../src/amounts.ts'
import { useState } from 'react'
import { MEALS, type CatalogShelf, type Meal, type PantryIngredient, type Recipe } from '../src/schema.ts'
import { formatKcal, formatMinutes } from '../src/format.ts'
import { totalMinutes } from '../src/schema.ts'
import { roundForUnit } from '../src/breakfast.ts'
import { entryFor, goesLast, lastWithinSections } from '../src/pickerOptions.ts'
import { servingTabs, withSide, writtenTab } from '../src/serving.ts'
import { dayIn, weekdayIn } from '../src/planDays.ts'
import type { Placement } from './plan.ts'
import { BATCHES, batchOf, formatBatches, formatMakes, isBaking, perOne } from '../src/baking.ts'
import { saveRecipe } from '../src/api.ts'
import { BatchSize } from '../src/components/BatchSize.tsx'
import { ChangeButton } from '../src/components/ChangeRecipe.tsx'
import { ChoiceBox } from '../src/components/ChoiceBox.tsx'
import { PhotoCredit, PhotoPicker } from '../src/components/PhotoPicker.tsx'
import { Stepper } from './Stepper.tsx'
import { METHODS, hasMethods, type Method } from '../src/method.ts'
import { plannedSteps } from '../src/stepPlan.ts'
import { useMethod } from '../src/useMethod.ts'
import { say, word } from '../src/language.ts'

export type SheetDay = { date: string; label: string }

type Props = {
  recipe: Recipe
  pantry: readonly PantryIngredient[]
  shelves: readonly CatalogShelf[]
  /** Where a stored photo is loaded from: this plus its file name. */
  image: (file: string) => string
  /** The days that can be chosen, in order, per meal (a dinner can be tonight, a lunch not). */
  days: Readonly<Record<Meal, readonly SheetDay[]>>
  /** Title of the dish already on a day, per meal, for days held by another recipe. */
  takenBy: Readonly<Record<Meal, ReadonlyMap<string, string>>>
  /** The meal the week was showing when the sheet opened: the day chips start on it. */
  meal: Meal
  /** Where the dish is now, when it was opened from the week; null when it is being added. */
  current: Placement | null
  /** The day to start on when adding (an empty day was tapped). */
  suggested: Placement | null
  portions: number
  side: string | undefined
  onSave: (to: Placement, portions: number, side: string | undefined) => void
  onRemove: () => void
  onClose: () => void
  /** The program's own page for it: swaps, amounts, photo, rating, archive. */
  onEdit: () => void
  /** Laga-läget for this dish, when it is being cooked: where it is. */
  cooking: { page: number; steps: number } | null
  /** Start cooking this dish, for the portions and side chosen here. */
  onCook: (portions: number, side: string | undefined, method: Method) => void
  onResume: () => void
  onEndCooking: () => void
}

const same = (a: Placement | null, b: Placement | null): boolean =>
  a === b || (a !== null && b !== null && a !== 'someday' && b !== 'someday' && a.date === b.date && a.meal === b.meal)

/**
 * One recipe, full screen: when it is eaten (a day, or "Någon dag"), how many
 * portions, what it is eaten with, and the ingredients and steps for exactly that.
 */
export function RecipeSheet(props: Props) {
  const { recipe, pantry, shelves, image, days, takenBy, current, onSave, onRemove, onClose, cooking } = props
  const data = { pantry, shelves }
  const written = writtenTab(recipe, data)
  const tabs = written ? servingTabs(data) : []
  /** Baking and desserts are no dinner: they lie under "Någon dag", which is how they reach Handla. */
  const baked = isBaking(recipe)
  const [placement, setPlacement] = useState<Placement | null>(current ?? (baked ? 'someday' : props.suggested))
  /** Middag or Lunch over the day chips; a day chosen is that meal's. */
  const [meal, setMeal] = useState<Meal>(
    placement && placement !== 'someday' ? placement.meal : props.meal,
  )
  const [portions, setPortions] = useState(props.portions)
  /** Ugn or Airfryer, for a recipe that has both; the choice is remembered on the phone. */
  const [method, setMethod] = useMethod()
  const [picking, setPicking] = useState(false)
  const [side, setSide] = useState(props.side ?? written ?? undefined)

  const shown = withSide(recipe, side, data)
  const scale = portions / recipe.servings
  const rows = lastWithinSections(
    shown.ingredients,
    (i) => i.section,
    (i) => goesLast(entryFor(i, pantry), i.name),
  )
  const sideToSave = side === written ? undefined : side
  const changed =
    !current || !same(current, placement) || props.portions !== portions || (props.side ?? undefined) !== sideToSave

  /** The bank tells the app, which shows the recipe anew. */
  const saveBatch = async (next: Recipe) => {
    try {
      const saved = await saveRecipe(next)
      setPortions(batchOf(saved) * (portions / batchOf(recipe)))
    } catch (e) {
      window.alert((e as Error).message)
    }
  }

  const saveChoice = async (next: Recipe) => {
    try {
      await saveRecipe(next)
    } catch (e) {
      window.alert((e as Error).message)
    }
  }

  const save = () => {
    if (!placement) return
    if (placement !== 'someday') {
      const other = takenBy[placement.meal].get(placement.date)
      const day = weekdayIn(placement.date)
      const when = placement.meal === 'lunch' ? say('till lunch på {0}', day) : say('på {0}', day)
      if (other && !same(current, placement) && !window.confirm(say('{0} är planerad {1}. Ersätta den?', other, when))) return
    }
    // Veckan counts whole portions; half a batch of five is only for "Någon dag".
    onSave(placement, placement === 'someday' ? portions : Math.max(1, Math.round(portions)), sideToSave)
  }

  const chip = (key: string, label: string, target: Placement, taken: boolean) => {
    const on = same(placement, target)
    return (
      <button
        key={key}
        type="button"
        onClick={() => setPlacement(target)}
        className={`shrink-0 border px-3 py-2 font-sans text-[0.82rem] ${
          on ? 'border-ink bg-ink text-paper' : taken ? 'border-ochre text-ochre' : 'border-rule text-ink'
        }`}
      >
        {label}
      </button>
    )
  }

  const where =
    placement === null
      ? null
      : placement === 'someday'
        ? baked ? say('under Någon dag') : say('någon dag')
        : `${placement.meal === 'lunch' ? `${say('lunch')} ` : ''}${dayIn(days[placement.meal].find((d) => d.date === placement.date)?.label ?? placement.date)}`

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-paper">
      <header className="pt-safe flex items-center justify-between border-b border-ink px-4">
        <button type="button" onClick={onClose} className="flex h-14 items-center gap-2 pr-4 font-sans text-[1.15rem] text-ink">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
          {say('Tillbaka')}
        </button>
        <span className="flex">
          <button type="button" onClick={props.onEdit} className="h-14 px-4 font-sans text-[1rem] text-ink-soft">
            {say('Ändra')}
          </button>
          {current && (
            <button type="button" onClick={onRemove} className="h-14 pl-2 font-sans text-[1rem] text-ink-soft">
              {say('Ta bort')}
            </button>
          )}
        </span>
      </header>

      {cooking && (
        <div className="flex items-center justify-between gap-3 border-b border-teal bg-teal px-4 py-3 text-paper">
          <span className="font-sans text-[1.1rem] leading-tight">
            {say('Du lagar: {0}', cooking.page === 0 ? say('ta fram') : say('steg {0} av {1}', cooking.page, cooking.steps))}
          </span>
          <span className="flex shrink-0 gap-2">
            <button type="button" onClick={props.onEndCooking} className="h-12 rounded-xl border-2 border-paper px-3 font-sans text-[1rem]">
              {say('Avsluta')}
            </button>
            <button type="button" onClick={props.onResume} className="h-12 rounded-xl bg-paper px-4 font-sans text-[1rem] font-semibold text-teal">
              {say('Fortsätt')}
            </button>
          </span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {recipe.image && (
          <img src={image(recipe.image.file)} alt="" className="aspect-[16/10] w-full bg-rule object-cover" />
        )}
        {picking && <PhotoPicker recipe={recipe} onChosen={() => undefined} onClose={() => setPicking(false)} />}
        <div className="px-4 pt-4 pb-6">
          <p className="font-sans text-[0.68rem] tracking-[0.24em] text-accent uppercase">{recipe.cuisine ? word(recipe.cuisine) : say('Recept')}</p>
          <h1 className="wonk mt-1 font-display text-[2.3rem] leading-[1.05] font-semibold text-balance text-ink">
            {shown.title}
          </h1>
          <p className="numerals mt-2 font-sans text-[1.1rem] text-ink-soft">
            <span className={baked ? '' : 'text-[1.6rem] font-bold text-accent'}>{formatKcal(recipe.nutrition.perServing.kcal)}</span>{say(' kcal {0}{1}', perOne(recipe), totalMinutes(recipe) > 0 && ` · ${formatMinutes(totalMinutes(recipe))}`)}
          </p>

          <ChoiceBox recipe={recipe} pantry={pantry} onChange={saveChoice} className="mt-4" />

          {(!baked || (current !== null && current !== 'someday')) && (<>
          <p className="mt-5 mb-2 font-sans text-[0.68rem] font-semibold tracking-[0.14em] text-ochre uppercase">{say('När')}</p>
          <div className="mb-2 grid w-48 grid-cols-2 border border-ink" role="radiogroup" aria-label={say('Måltid')}>
            {MEALS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={meal === m}
                onClick={() => {
                  setMeal(m)
                  // The chosen day follows to the other meal, if it is one of its days.
                  if (placement && placement !== 'someday' && placement.meal !== m) {
                    setPlacement(days[m].some((d) => d.date === placement.date) ? { date: placement.date, meal: m } : null)
                  }
                }}
                className={`py-2 font-sans text-[0.85rem] ${meal === m ? 'bg-ink text-paper' : 'text-ink'} [&:not(:first-child)]:border-l [&:not(:first-child)]:border-ink`}
              >
                {m === 'lunch' ? say('Lunch') : say('Middag')}
              </button>
            ))}
          </div>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {days[meal].map((d) => {
              const target: Placement = { date: d.date, meal }
              return chip(d.date, d.label, target, takenBy[meal].has(d.date) && !same(current, target))
            })}
            {chip('someday', say('Någon dag'), 'someday', false)}
          </div>
          </>)}

          {recipe.makes ? (
            <div className="mt-4 border-y border-rule py-3">
              <p className="font-sans text-[1.1rem] text-ink">{say('Ger {0}', formatMakes(portions, recipe.makes))}</p>
              <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4">
                {BATCHES.map((n) => {
                  const on = Math.abs(portions - batchOf(recipe) * n) < 0.001
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setPortions(batchOf(recipe) * n)}
                      className={`min-h-12 shrink-0 border px-4 font-sans text-[1rem] ${on ? 'border-ink bg-ink text-paper' : 'border-rule text-ink'}`}
                    >
                      {formatBatches(n)}
                    </button>
                  )
                })}
              </div>
              <div className="mt-2"><BatchSize recipe={recipe} onChange={(next) => void saveBatch(next)} /></div>
              {portions !== recipe.servings && <p className="mt-1 font-sans text-[0.95rem] text-ink-soft">{say('Mängderna är omräknade. Det som står i stegen gäller {0}.', formatMakes(recipe.servings, recipe.makes))}</p>}
            </div>
          ) : (
            <div className="mt-4 flex items-center justify-between border-y border-rule py-3">
              <span className="font-sans text-[0.9rem] text-ink">{say('Portioner')}</span>
              <Stepper value={portions} onChange={setPortions} />
            </div>
          )}

          {tabs.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 font-sans text-[0.68rem] font-semibold tracking-[0.14em] text-ochre uppercase">{say('Till servering')}</p>
              <div className="grid grid-cols-5 border border-ink">
                {tabs.map((tab) => (
                  <button
                    key={tab.entry}
                    type="button"
                    onClick={() => setSide(tab.entry)}
                    className={`px-0.5 py-2.5 font-sans text-[0.85rem] ${
                      side === tab.entry ? 'bg-ink text-paper' : 'text-ink'
                    } [&:not(:first-child)]:border-l [&:not(:first-child)]:border-ink`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!cooking && (
            <button
              type="button"
              onClick={() => props.onCook(portions, side === written ? undefined : side, method)}
              className="mt-5 flex h-16 w-full items-center justify-center gap-2.5 rounded-xl bg-accent font-sans text-[1.3rem] font-semibold text-paper"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 4l14 8-14 8z" />
              </svg>
              {baked ? say('Börja baka') : say('Börja laga')}
            </button>
          )}
          <ChangeButton recipe={recipe} className="mt-3 h-14 w-full rounded-xl border border-ink-soft font-sans text-[1.15rem] font-semibold text-ink" />

          <h2 className="mt-8 border-b border-ink pb-1.5 font-display text-[1.75rem] font-semibold text-ink">
            {say('Ingredienser ')}
            <span className="font-sans text-[1rem] font-normal text-ink-soft">
              · {formatMakes(portions, recipe.makes ?? 'portioner')}
            </span>
          </h2>
          <ul>
            {rows.map((row, index) => {
              const heading = row.section && row.section !== rows[index - 1]?.section ? row.section : null
              return (
                <li key={index}>
                  {heading && (
                    <p className="pt-5 pb-1 font-sans text-[1.05rem] font-semibold text-ochre">
                      {heading === 'Marinad' && recipe.marinade
                        ? say('Marinad: {0}', recipe.marinade.name)
                        : heading === 'Sås' && recipe.sauce
                          ? say('Sås: {0}', recipe.sauce.name)
                          : word(heading)}
                    </p>
                  )}
                  <div className="grid grid-cols-[6.4rem_minmax(0,1fr)] items-baseline gap-3 border-b border-rule py-3">
                    <span className="numerals font-sans text-[1.35rem] font-bold text-ink">
                      {amountText(roundForUnit(row.quantity * scale, row.unit), row.unit)}
                    </span>
                    <span className="font-sans text-[1.35rem] leading-tight text-ink">
                      {row.name}
                      {row.optional && <span className="ml-1.5 text-[0.95rem] text-ink-soft">{say('valfritt')}</span>}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>

          <h2 className="mt-10 border-b border-ink pb-1.5 font-display text-[1.75rem] font-semibold text-ink">{say('Gör så här')}</h2>
          {hasMethods(recipe) && (
            <div className="mt-4 grid grid-cols-2 border border-ink" role="tablist" aria-label={say('Tillagning')}>
              {METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={method === m.id}
                  onClick={() => setMethod(m.id)}
                  className={`py-3 font-sans text-[1.1rem] ${method === m.id ? 'bg-ink text-paper' : 'text-ink'} [&:not(:first-child)]:border-l [&:not(:first-child)]:border-ink`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
          {recipe.marinade && <PartBox title={say('Marinaden')} part={recipe.marinade} />}
          <ol className="mt-4 space-y-5">
            {plannedSteps(shown, method, data).map(({ text }, index) => (
              <li key={index} className="grid grid-cols-[2.2rem_minmax(0,1fr)] gap-2">
                <span className="numerals font-display text-[1.45rem] leading-[1.3] font-bold text-accent">{index + 1}</span>
                <p className="font-sans text-[1.3rem] leading-[1.45] text-ink">{text}</p>
              </li>
            ))}
          </ol>
          {recipe.sauce && <PartBox title={say('Såsen')} part={recipe.sauce} />}
          {recipe.notes && (
            <details className="group mt-8 border-l-2 border-ochre bg-accent-soft/40">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 font-sans text-[1.05rem] font-semibold text-ochre [&::-webkit-details-marker]:hidden">
                {say('Att tänka på')}
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </summary>
              <p className="px-3 pb-3 font-sans text-[1.05rem] leading-relaxed text-ink-soft">{recipe.notes}</p>
            </details>
          )}
          <div className="mt-8 border-t border-rule pt-4">
            <button type="button" onClick={() => setPicking(true)} className="min-h-12 border border-ink px-5 font-sans text-[1.05rem] text-ink">
              {recipe.image ? say('Byt bild') : say('Välj bild')}
            </button>
            {recipe.image && <p className="mt-2 font-sans text-[0.95rem] leading-relaxed text-ink-soft"><PhotoCredit recipe={recipe} /></p>}
          </div>
        </div>
      </div>

      {/* Nothing to save on a dish already planned as it is: no button (the user, 2026-11-25). */}
      {changed && (
      <footer className="pb-safe border-t border-ink bg-paper px-4 pt-3">
        <button
          type="button"
          disabled={!placement || !changed}
          onClick={save}
          className="mb-3 w-full bg-ink py-3.5 font-sans text-[0.95rem] text-paper disabled:opacity-40"
        >
          {!placement
            ? say('Välj när ovan')
            : !current
              ? say('Lägg till {0}', where)
              : changed
                ? say('Spara ändringen')
                : say('Sparad')}
        </button>
      </footer>
      )}
    </div>
  )
}

/** A marinade's or sauce's own steps, around the recipe's (src/parts.ts). */
function PartBox({ title, part }: { title: string; part: { name: string; steps: readonly string[] } }) {
  if (part.steps.length === 0) return null
  return (
    <div className="mt-4 border-l-2 border-accent bg-accent-soft/40 px-3 py-2.5">
      <p className="font-sans text-[1.05rem] font-semibold text-accent">
        {title}: {part.name}
      </p>
      <ul className="mt-1.5 space-y-2.5">
        {part.steps.map((step, index) => (
          <li key={index} className="font-sans text-[1.2rem] leading-[1.45] text-ink">
            {step}
          </li>
        ))}
      </ul>
    </div>
  )
}
