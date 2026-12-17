import { useEffect, useRef } from 'react'
import { lockScroll } from '../scrollLock.ts'
import { imageUrl, ingredientImage } from '../api.ts'
import { totalMinutes, type PantryIngredient, type Recipe } from '../schema.ts'
import { formatAmount, formatKcal, formatMinutes, formatQuantity } from '../format.ts'
import { roundForUnit } from '../breakfast.ts'
import { entryFor, goesLast, lastWithinSections } from '../pickerOptions.ts'
import { Thumb } from './ProductPicker.tsx'
import { recipeHref } from '../routing.ts'
import { MARINADE_SECTION, PARTS, SAUCE_SECTION } from '../parts.ts'
import { PartSteps } from './PartSteps.tsx'
import { MethodTabs } from './MethodTabs.tsx'
import { hasMethods, stepsFor } from '../method.ts'
import { useMethod } from '../useMethod.ts'

type Props = {
  recipe: Recipe
  pantry: readonly PantryIngredient[]
  /**
   * "Välj den här": choose the recipe; the caller closes this and what is under it.
   * Without it (an evening already planned) the button opens the recipe page instead.
   */
  onChoose?: () => void
  /** "Tillbaka" and Esc: close this only, leaving the list under it as it was. */
  onBack: () => void
}

/** Portions the preview shows the ingredients for — the recipe page's default. */
const PORTIONS = 1

/**
 * A recipe to read before choosing it, over the Veckan picker: photo, the
 * number, ingredients for one portion and the steps. Nothing on it can be
 * changed — that is the recipe page's job — so it is narrower than that page.
 */
export function RecipePreview({ recipe, pantry, onChoose, onBack }: Props) {
  const [method, setMethod] = useMethod()
  const backRef = useRef(onBack)
  useEffect(() => {
    backRef.current = onBack
  })

  useEffect(() => {
    // Captured before the picker's own Esc handler, so Esc closes only this.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      backRef.current()
    }
    window.addEventListener('keydown', onKey, true)
    // Opened from a planned evening there is no picker under it holding the page still.
    const unlock = lockScroll()
    return () => {
      window.removeEventListener('keydown', onKey, true)
      unlock()
    }
  }, [])

  const scale = PORTIONS / recipe.servings
  const rows = lastWithinSections(
    recipe.ingredients,
    (i) => i.section,
    (i) => goesLast(entryFor(i, pantry), i.name),
  )
  const sectionKcal = new Map<string, number>()
  for (const i of recipe.ingredients) {
    if (i.section) sectionKcal.set(i.section, (sectionKcal.get(i.section) ?? 0) + i.computed.kcal / recipe.servings)
  }
  const src = imageUrl(recipe)

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onBack()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={recipe.title}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:max-h-[88vh] sm:rounded-[28px]"
      >
        <header className="flex items-center justify-between gap-4 border-b border-rule px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="font-sans text-[0.85rem] text-ink-soft hover:text-accent"
          >
            ← Tillbaka
          </button>
          {onChoose ? (
            <button
              type="button"
              onClick={onChoose}
              className="border border-accent bg-accent font-semibold px-3 py-1.5 font-sans text-[0.85rem] text-paper transition-colors hover:opacity-90"
            >
              Välj den här
            </button>
          ) : (
            <a
              href={recipeHref(recipe.id)}
              className="border border-rule px-3 py-1.5 font-sans text-[0.85rem] text-ink-soft transition-colors hover:border-ink hover:text-ink"
            >
              Öppna receptet
            </a>
          )}
        </header>

        <div className="overflow-y-auto px-4 py-5 sm:px-6">
          <div className="grid gap-5 sm:grid-cols-[1fr_12rem] sm:items-start">
            <div>
              <p className="font-sans text-[0.8rem] text-accent">
                {recipe.cuisine ?? 'Recept'}
              </p>
              <h2 className="wonk mt-2 font-display text-[1.9rem] leading-[1.02] font-semibold text-balance text-ink">
                {recipe.title}
              </h2>
              {recipe.description && (
                <p className="mt-3 font-sans text-[0.88rem] leading-relaxed text-ink-soft">{recipe.description}</p>
              )}
              <p className="numerals mt-3 font-sans text-[0.8rem] text-ink-soft">
                <span className="text-[1.3rem] font-semibold text-accent">
                  {formatKcal(recipe.nutrition.perServing.kcal)}
                </span>{' '}
                kcal per portion · {formatMinutes(totalMinutes(recipe))}
                {recipe.origin && (
                  <span className="text-ink-faint">
                    {' '}
                    · {recipe.origin.name}
                    {recipe.origin.rating && `, ${formatAmount(recipe.origin.rating.value)} av 5`}
                  </span>
                )}
              </p>
            </div>
            {src && (
              <div className="aspect-[5/4] overflow-hidden bg-rule">
                <img src={src} alt={recipe.image?.alt ?? recipe.title} className="h-full w-full object-cover" />
              </div>
            )}
          </div>

          <div className="mt-6 grid gap-8 sm:grid-cols-[1fr_1.15fr]">
            <section>
              <h3 className="border-b border-rule pb-1.5 font-display text-lg font-semibold text-ink">
                Ingredienser <span className="font-sans text-[0.85rem] text-ink-faint">· {PORTIONS} portion</span>
              </h3>
              <ul>
                {rows.map((i, index) => {
                  const entry = entryFor(i, pantry)
                  const quantity = scale === 1 ? i.quantity : roundForUnit(i.quantity * scale, i.unit)
                  const heading = i.section && i.section !== rows[index - 1]?.section ? i.section : null
                  return (
                    <li key={index}>
                      {heading && (
                        <p className="flex items-baseline justify-between gap-3 pt-4 pb-1 font-sans text-[0.8rem] font-semibold text-ochre">
                          {heading === MARINADE_SECTION && recipe.marinade
                            ? `${heading}: ${recipe.marinade.name}`
                            : heading === SAUCE_SECTION && recipe.sauce
                              ? `${heading}: ${recipe.sauce.name}`
                              : heading}
                          <span className="numerals font-normal tracking-normal text-ink-faint normal-case">
                            {formatKcal(sectionKcal.get(heading) ?? 0)} kcal
                          </span>
                        </p>
                      )}
                      <div className="flex items-center gap-2.5 border-b border-rule py-1">
                        <Thumb image={entry ? ingredientImage(entry) : null} alt={i.name} className="w-6 shrink-0" />
                        <span className="numerals w-16 shrink-0 font-sans text-[0.8rem] text-ink-soft">
                          {formatQuantity(quantity)} {i.unit}
                        </span>
                        <span className="min-w-0 flex-1 font-sans text-[0.85rem] text-ink">
                          {i.name}
                          {i.optional && <span className="ml-1.5 text-[0.8rem] text-ink-faint">valfritt</span>}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>

            <section>
              <h3 className="border-b border-rule pb-1.5 font-display text-lg font-semibold text-ink">Gör så här</h3>
              {hasMethods(recipe) && <MethodTabs method={method} onChange={setMethod} />}
              {recipe.marinade && <PartSteps title={PARTS.marinade.steps} part={recipe.marinade} />}
              <ol className="mt-3 space-y-3">
                {stepsFor(recipe, method).map((step, index) => (
                  <li key={index} className="flex gap-3">
                    <span className="numerals shrink-0 font-sans text-[0.85rem] font-semibold text-accent">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <p className="font-sans text-[0.85rem] leading-relaxed text-ink">{step}</p>
                  </li>
                ))}
              </ol>
              {recipe.sauce && <PartSteps title={PARTS.sauce.steps} part={recipe.sauce} />}
              {recipe.notes && (
                <div className="mt-5 rounded-[16px] bg-ochre-soft px-3 py-2">
                  <p className="font-sans text-[0.8rem] font-semibold text-ochre">
                    Att tänka på
                  </p>
                  <p className="mt-1 font-sans text-[0.8rem] leading-relaxed text-ink-soft">{recipe.notes}</p>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
