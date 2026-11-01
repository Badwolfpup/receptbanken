import { useState } from 'react'
import type { CatalogShelf, PantryIngredient, Recipe } from '../src/schema.ts'
import { formatKcal, formatMinutes, formatQuantity } from '../src/format.ts'
import { totalMinutes } from '../src/schema.ts'
import { roundForUnit } from '../src/breakfast.ts'
import { entryFor, goesLast, lastWithinSections } from '../src/pickerOptions.ts'
import { servingTabs, withSide, writtenTab } from '../src/serving.ts'
import { WEEKDAYS, fromIso } from '../src/planDays.ts'
import type { Placement } from './plan.ts'
import { Stepper } from './Stepper.tsx'

export type SheetDay = { date: string; label: string }

type Props = {
  recipe: Recipe
  pantry: readonly PantryIngredient[]
  shelves: readonly CatalogShelf[]
  /** Where a stored photo is loaded from: this plus its file name. */
  image: (file: string) => string
  /** The days that can be chosen, in order. */
  days: readonly SheetDay[]
  /** Title of the dish already on a day, for days held by another recipe. */
  takenBy: ReadonlyMap<string, string>
  /** Where the dish is now, when it was opened from the week; null when it is being added. */
  current: Placement | null
  /** The day to start on when adding (an empty day was tapped). */
  suggested: Placement | null
  portions: number
  side: string | undefined
  onSave: (to: Placement, portions: number, side: string | undefined) => void
  onRemove: () => void
  onClose: () => void
}

const same = (a: Placement | null, b: Placement | null): boolean =>
  a === b || (a !== null && b !== null && a !== 'someday' && b !== 'someday' && a.date === b.date)

/**
 * One recipe, full screen: when it is eaten (a day, or "Någon dag"), how many
 * portions, what it is eaten with, and the ingredients and steps for exactly that.
 */
export function RecipeSheet(props: Props) {
  const { recipe, pantry, shelves, image, days, takenBy, current, onSave, onRemove, onClose } = props
  const data = { pantry, shelves }
  const written = writtenTab(recipe, data)
  const tabs = written ? servingTabs(data) : []
  const [placement, setPlacement] = useState<Placement | null>(current ?? props.suggested)
  const [portions, setPortions] = useState(props.portions)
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
      const other = takenBy.get(placement.date)
      const day = WEEKDAYS[fromIso(placement.date).getDay()]!.toLowerCase()
      if (other && !same(current, placement) && !window.confirm(`${other} är planerad på ${day}. Ersätta den?`)) return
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
        : (days.find((d) => d.date === placement.date)?.label ?? placement.date).toLowerCase()

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-paper">
      <header className="pt-safe flex items-center justify-between border-b border-ink px-4">
        <button type="button" onClick={onClose} className="py-3 pr-4 font-sans text-[0.8rem] tracking-[0.12em] text-ink-soft uppercase">
          ← Tillbaka
        </button>
        {current && (
          <button type="button" onClick={onRemove} className="py-3 pl-4 font-sans text-[0.8rem] text-ink-faint">
            Ta bort
          </button>
        )}
      </header>

      <div className="flex-1 overflow-y-auto">
        {recipe.image && (
          <img src={image(recipe.image.file)} alt="" className="aspect-[16/10] w-full bg-rule object-cover" />
        )}
        <div className="px-4 pt-4 pb-6">
          <p className="font-sans text-[0.68rem] tracking-[0.24em] text-accent uppercase">{recipe.cuisine ?? 'Recept'}</p>
          <h1 className="wonk mt-1 font-display text-[1.75rem] leading-[1.05] font-semibold text-balance text-ink">
            {recipe.title}
          </h1>
          <p className="numerals mt-2 font-sans text-[0.85rem] text-ink-soft">
            <span className="text-[1.3rem] font-semibold text-accent">{formatKcal(recipe.nutrition.perServing.kcal)}</span> kcal
            per portion · {formatMinutes(totalMinutes(recipe))}
          </p>

          <p className="mt-5 mb-2 font-sans text-[0.68rem] font-semibold tracking-[0.14em] text-ochre uppercase">När</p>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {days.map((d) => chip(d.date, d.label, { date: d.date }, takenBy.has(d.date) && !same(current, { date: d.date })))}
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

          <h2 className="mt-6 border-b border-ink pb-1.5 font-display text-lg font-medium text-ink">
            Ingredienser{' '}
            <span className="font-sans text-[0.75rem] text-ink-faint">
              · {portions} {portions === 1 ? 'portion' : 'portioner'}
            </span>
          </h2>
          <ul>
            {rows.map((row, index) => {
              const entry = entryFor(row, pantry)
              const heading = row.section && row.section !== rows[index - 1]?.section ? row.section : null
              return (
                <li key={index}>
                  {heading && (
                    <p className="pt-4 pb-1 font-sans text-[0.68rem] font-semibold tracking-[0.14em] text-ochre uppercase">
                      {heading}
                    </p>
                  )}
                  <div className="flex items-center gap-3 border-b border-rule py-1.5">
                    {entry?.image ? (
                      <img
                        src={image(entry.image.file)}
                        alt=""
                        className={`size-9 shrink-0 bg-white ${entry.image.source === 'willys' ? 'object-contain' : 'object-cover'}`}
                      />
                    ) : (
                      <span className="size-9 shrink-0 bg-rule/40" />
                    )}
                    <span className="numerals w-[4.5rem] shrink-0 font-sans text-[0.85rem] text-ink-soft">
                      {formatQuantity(roundForUnit(row.quantity * scale, row.unit))} {row.unit}
                    </span>
                    <span className="min-w-0 flex-1 font-sans text-[0.9rem] text-ink">
                      {row.name}
                      {row.optional && <span className="ml-1.5 text-[0.7rem] text-ink-faint">valfritt</span>}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>

          <h2 className="mt-8 border-b border-ink pb-1.5 font-display text-lg font-medium text-ink">Gör så här</h2>
          <ol className="mt-3 space-y-3">
            {recipe.steps.map((step, index) => (
              <li key={index} className="flex gap-3">
                <span className="numerals shrink-0 font-sans text-[0.75rem] font-semibold text-accent">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <p className="font-sans text-[0.9rem] leading-relaxed text-ink">{step}</p>
              </li>
            ))}
          </ol>
          {recipe.notes && (
            <div className="mt-6 border-l-2 border-ochre bg-accent-soft/40 px-3 py-2">
              <p className="font-sans text-[0.66rem] font-semibold tracking-[0.14em] text-ochre uppercase">Att tänka på</p>
              <p className="mt-1 font-sans text-[0.85rem] leading-relaxed text-ink-soft">{recipe.notes}</p>
            </div>
          )}
        </div>
      </div>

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
    </div>
  )
}
