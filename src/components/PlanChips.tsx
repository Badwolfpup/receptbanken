import { useEffect, useState } from 'react'
import { clearPlanEntry, loadPlan, savePlanEntry } from '../api.ts'
import type { Plan, Recipe } from '../schema.ts'
import { WEEKDAYS, dateLabel, fromIso, windowDays } from '../planDays.ts'

type Props = {
  recipe: Recipe
}

/**
 * The Veckan window as seven chips on a recipe page: put this recipe on a day,
 * or take it off again. A day held by another recipe asks before replacing it.
 */
export function PlanChips({ recipe }: Props) {
  const [plan, setPlan] = useState<Plan | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadPlan().then(setPlan, (e: Error) => setError(e.message))
  }, [])

  if (!plan) return error ? <p className="mt-6 font-sans text-[0.8rem] text-over">Kunde inte hämta Veckan: {error}</p> : null

  const entryFor = new Map(plan.entries.map((e) => [e.date, e]))

  const toggle = async (date: string) => {
    const entry = entryFor.get(date)
    if (entry && entry.recipeId !== recipe.id) {
      const day = `${WEEKDAYS[fromIso(date).getDay()]} ${dateLabel(date)}`
      if (!window.confirm(`${day} har redan ${entry.title}. Byta till ${recipe.title}?`)) return
    }
    setSaving(true)
    setError(null)
    try {
      setPlan(
        entry?.recipeId === recipe.id
          ? await clearPlanEntry(date)
          : await savePlanEntry({ date, recipeId: recipe.id, title: recipe.title }),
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
        <span className="mr-2 font-sans text-[0.8rem] text-ink-faint">Veckan</span>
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
                  ? `${weekday} ${dateLabel(date)}: den här rätten — klicka för att ta bort`
                  : entry
                    ? `${weekday} ${dateLabel(date)}: ${entry.title}`
                    : `${weekday} ${dateLabel(date)}: ledig`
              }
              className={`numerals border px-3 py-1 font-sans text-[0.8rem] transition-colors disabled:opacity-50 ${state}`}
            >
              {weekday.slice(0, 3)} {fromIso(date).getDate()}
            </button>
          )
        })}
      </div>
      {error && <p className="mt-2 font-sans text-[0.8rem] text-over">Kunde inte spara: {error}</p>}
    </div>
  )
}
