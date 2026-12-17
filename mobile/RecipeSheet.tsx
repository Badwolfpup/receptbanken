import { useState } from 'react'
import { MEALS, type CatalogShelf, type Meal, type PantryIngredient, type Recipe } from '../src/schema.ts'
import { formatKcal, formatMinutes, formatQuantity } from '../src/format.ts'
import { totalMinutes } from '../src/schema.ts'
import { roundForUnit } from '../src/breakfast.ts'
import { entryFor, goesLast, lastWithinSections } from '../src/pickerOptions.ts'
import { servingTabs, withSide, writtenTab } from '../src/serving.ts'
import { WEEKDAYS, fromIso } from '../src/planDays.ts'
import type { Placement } from './plan.ts'
import { Stepper } from './Stepper.tsx'
import { METHODS, hasMethods, stepsFor, type Method } from '../src/method.ts'
import { useMethod } from '../src/useMethod.ts'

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
  const [placement, setPlacement] = useState<Placement | null>(current ?? props.suggested)
  /** Middag or Lunch over the day chips; a day chosen is that meal's. */
  const [meal, setMeal] = useState<Meal>(
    placement && placement !== 'someday' ? placement.meal : props.meal,
  )
  const [portions, setPortions] = useState(props.portions)
  /** Ugn or Airfryer, for a recipe that has both; the choice is remembered on the phone. */
  const [method, setMethod] = useMethod()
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

  const save = () => {
    if (!placement) return
    if (placement !== 'someday') {
      const other = takenBy[placement.meal].get(placement.date)
      const day = WEEKDAYS[fromIso(placement.date).getDay()]!.toLowerCase()
      const when = placement.meal === 'lunch' ? `till lunch på ${day}` : `på ${day}`
      if (other && !same(current, placement) && !window.confirm(`${other} är planerad ${when}. Ersätta den?`)) return
    }
    onSave(placement, portions, sideToSave)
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
        ? 'någon dag'
        : `${placement.meal === 'lunch' ? 'lunch ' : ''}${(days[placement.meal].find((d) => d.date === placement.date)?.label ?? placement.date).toLowerCase()}`

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-paper">
      <header className="pt-safe flex items-center justify-between border-b border-ink px-4">
        <button type="button" onClick={onClose} className="flex h-14 items-center gap-2 pr-4 font-sans text-[1.15rem] text-ink">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
          Tillbaka
        </button>
        {current && (
          <button type="button" onClick={onRemove} className="h-14 pl-4 font-sans text-[1rem] text-ink-soft">
            Ta bort
          </button>
        )}
      </header>

      {cooking && (
        <div className="flex items-center justify-between gap-3 border-b border-teal bg-teal px-4 py-3 text-paper">
          <span className="font-sans text-[1.1rem] leading-tight">
            Du lagar: {cooking.page === 0 ? 'ta fram' : `steg ${cooking.page} av ${cooking.steps}`}
          </span>
          <span className="flex shrink-0 gap-2">
            <button type="button" onClick={props.onEndCooking} className="h-12 rounded-xl border-2 border-paper px-3 font-sans text-[1rem]">
              Avsluta
            </button>
            <button type="button" onClick={props.onResume} className="h-12 rounded-xl bg-paper px-4 font-sans text-[1rem] font-semibold text-teal">
              Fortsätt
            </button>
          </span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {recipe.image && (
          <img src={image(recipe.image.file)} alt="" className="aspect-[16/10] w-full bg-rule object-cover" />
        )}
        <div className="px-4 pt-4 pb-6">
          <p className="font-sans text-[0.68rem] tracking-[0.24em] text-accent uppercase">{recipe.cuisine ?? 'Recept'}</p>
          <h1 className="wonk mt-1 font-display text-[2.3rem] leading-[1.05] font-semibold text-balance text-ink">
            {shown.title}
          </h1>
          <p className="numerals mt-2 font-sans text-[1.1rem] text-ink-soft">
            <span className="text-[1.6rem] font-bold text-accent">{formatKcal(recipe.nutrition.perServing.kcal)}</span> kcal
            per portion · {formatMinutes(totalMinutes(recipe))}
          </p>

          <p className="mt-5 mb-2 font-sans text-[0.68rem] font-semibold tracking-[0.14em] text-ochre uppercase">När</p>
          <div className="mb-2 grid w-48 grid-cols-2 border border-ink" role="radiogroup" aria-label="Måltid">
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
                {m === 'lunch' ? 'Lunch' : 'Middag'}
              </button>
            ))}
          </div>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {days[meal].map((d) => {
              const target: Placement = { date: d.date, meal }
              return chip(d.date, d.label, target, takenBy[meal].has(d.date) && !same(current, target))
            })}
            {chip('someday', 'Någon dag', 'someday', false)}
          </div>

          <div className="mt-4 flex items-center justify-between border-y border-rule py-3">
            <span className="font-sans text-[0.9rem] text-ink">Portioner</span>
            <Stepper value={portions} onChange={setPortions} />
          </div>

          {tabs.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 font-sans text-[0.68rem] font-semibold tracking-[0.14em] text-ochre uppercase">Till servering</p>
              <div className="grid grid-cols-4 border border-ink">
                {tabs.map((tab) => (
                  <button
                    key={tab.entry}
                    type="button"
                    onClick={() => setSide(tab.entry)}
                    className={`py-2.5 font-sans text-[0.85rem] ${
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
              Börja laga
            </button>
          )}

          <h2 className="mt-8 border-b border-ink pb-1.5 font-display text-[1.75rem] font-semibold text-ink">
            Ingredienser{' '}
            <span className="font-sans text-[1rem] font-normal text-ink-soft">
              · {portions} {portions === 1 ? 'portion' : 'portioner'}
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
                        ? `Marinad: ${recipe.marinade.name}`
                        : heading === 'Sås' && recipe.sauce
                          ? `Sås: ${recipe.sauce.name}`
                          : heading}
                    </p>
                  )}
                  <div className="grid grid-cols-[6.4rem_minmax(0,1fr)] items-baseline gap-3 border-b border-rule py-3">
                    <span className="numerals font-sans text-[1.35rem] font-bold text-ink">
                      {formatQuantity(roundForUnit(row.quantity * scale, row.unit))} {row.unit}
                    </span>
                    <span className="font-sans text-[1.35rem] leading-tight text-ink">
                      {row.name}
                      {row.optional && <span className="ml-1.5 text-[0.95rem] text-ink-soft">valfritt</span>}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>

          <h2 className="mt-10 border-b border-ink pb-1.5 font-display text-[1.75rem] font-semibold text-ink">Gör så här</h2>
          {hasMethods(recipe) && (
            <div className="mt-4 grid grid-cols-2 border border-ink" role="tablist" aria-label="Tillagning">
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
          {recipe.marinade && <PartBox title="Marinaden" part={recipe.marinade} />}
          <ol className="mt-4 space-y-5">
            {stepsFor(recipe, method).map((step, index) => (
              <li key={index} className="grid grid-cols-[2.2rem_minmax(0,1fr)] gap-2">
                <span className="numerals font-display text-[1.45rem] leading-[1.3] font-bold text-accent">{index + 1}</span>
                <p className="font-sans text-[1.3rem] leading-[1.45] text-ink">{step}</p>
              </li>
            ))}
          </ol>
          {recipe.sauce && <PartBox title="Såsen" part={recipe.sauce} />}
          {recipe.notes && (
            <details className="group mt-8 border-l-2 border-ochre bg-accent-soft/40">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 font-sans text-[1.05rem] font-semibold text-ochre [&::-webkit-details-marker]:hidden">
                Att tänka på
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </summary>
              <p className="px-3 pb-3 font-sans text-[1.05rem] leading-relaxed text-ink-soft">{recipe.notes}</p>
            </details>
          )}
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
            ? 'Välj när ovan'
            : !current
              ? `Lägg till ${where}`
              : changed
                ? 'Spara ändringen'
                : 'Sparad'}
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
