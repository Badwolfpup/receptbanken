import { useEffect, useState } from 'react'
import { clearPlanEntry, loadPlan, savePlanEntry } from '../api.ts'
import { MEALS, mealOf, withMeal, type Meal, type Plan, type Recipe } from '../schema.ts'
import { askConfirm } from '../ask.ts'
import { onOutside } from '../outside.ts'
import { WEEKDAYS, dateLabel, fromIso, shortDay, windowDays } from '../planDays.ts'
import { say } from '../language.ts'

type Props = {
  recipe: Recipe
}

/**
 * The Veckan window as seven chips on a recipe page: put this recipe on a day,
 * or take it off again. A day held by another recipe asks before replacing it.
 * Middag or Lunch above the chips (2026-12-05): the chips are that meal's.
 */
export function PlanChips({ recipe }: Props) {
  const [plan, setPlan] = useState<Plan | null>(null)
  const [saving, setSaving] = useState(false)
  const [meal, setMeal] = useState<Meal>('middag')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadPlan().then(setPlan, (e: Error) => setError(e.message))
    return onOutside(() => void loadPlan().then(setPlan, () => undefined))
  }, [])

  if (!plan) return error ? <p className="mt-6 font-sans text-[0.8rem] text-over">{say('Kunde inte hämta Veckan: {0}', error)}</p> : null

  const entryFor = new Map(plan.entries.filter((e) => mealOf(e) === meal).map((e) => [e.date, e]))
  const mealWord = meal === 'lunch' ? say('lunch') : say('middag')

  const toggle = async (date: string) => {
    const entry = entryFor.get(date)
    if (entry && entry.recipeId !== recipe.id) {
      const day = `${WEEKDAYS[fromIso(date).getDay()]} ${dateLabel(date)}`
      if (!(await askConfirm(say('Byta rätt?'), say('{0} har redan {1} till {2}. Vill du ha {3} i stället?', day, entry.title, mealWord, recipe.title), say('Byt')))) return
    }
    setSaving(true)
    setError(null)
    try {
      setPlan(
        entry?.recipeId === recipe.id
          ? await clearPlanEntry(date, meal)
          : await savePlanEntry(withMeal({ date, recipeId: recipe.id, title: recipe.title }, meal)),
      )
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-sans text-[0.8rem] text-ink-faint">{say('Veckan')}</span>
        <span className="mr-2 flex overflow-hidden rounded-full border border-rule" role="radiogroup" aria-label={say('Måltid')}>
          {MEALS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={meal === m}
              onClick={() => setMeal(m)}
              className={`rounded-none px-2.5 py-0.5 font-sans text-[0.75rem] transition-colors ${
                meal === m ? 'bg-ink text-paper' : 'text-ink-soft hover:text-ink'
              }`}
            >
              {m === 'lunch' ? say('Lunch') : say('Middag')}
            </button>
          ))}
        </span>
        {windowDays(new Date()).map((date) => {
          const entry = entryFor.get(date)
          const mine = entry?.recipeId === recipe.id
          const weekday = WEEKDAYS[fromIso(date).getDay()]!
          const state = mine
            ? 'border-accent bg-accent text-paper hover:bg-ink hover:border-ink'
            : entry
              ? 'border-ochre/60 bg-ochre/15 text-ink hover:border-ink'
              : 'border-rule text-ink-soft hover:border-ink hover:text-ink'
          return (
            <button
              key={date}
              type="button"
              onClick={() => toggle(date)}
              disabled={saving}
              aria-pressed={mine}
              title={
                mine
                  ? say('{0} {1}, {2}: den här rätten — klicka för att ta bort', weekday, dateLabel(date), mealWord)
                  : entry
                    ? `${weekday} ${dateLabel(date)}: ${entry.title}`
                    : say('{0} {1}: ledig', weekday, dateLabel(date))
              }
              className={`numerals border px-3 py-1 font-sans text-[0.8rem] transition-colors disabled:opacity-50 ${state}`}
            >
              {shortDay(date)} {fromIso(date).getDate()}
            </button>
          )
        })}
      </div>
      {error && <p className="mt-2 font-sans text-[0.8rem] text-over">{say('Kunde inte spara: {0}', error)}</p>}
    </div>
  )
}
