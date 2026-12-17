import { useEffect, useMemo, useState } from 'react'
import { imageUrl, loadPlan } from '../api.ts'
import type { Plan, Recipe } from '../schema.ts'
import { formatKcal } from '../format.ts'
import { PLAN_HREF, recipeHref } from '../routing.ts'
import { WEEKDAYS, dateLabel, fromIso, isoLocal, windowDays } from '../planDays.ts'
import { BOWL_CLASS, bandText, bandVerdict } from '../bands.ts'

type Props = {
  recipes: readonly Recipe[]
  /** The day's calorie target from the latest weigh-in, if there is one. */
  dailyTarget: number | null
}

/**
 * The front page opens on what is for dinner: the first evening of the Veckan window
 * large, with its calories against the band and the day's budget, and the rest of the
 * week as a row of small cards. Choosing a dish is done in Veckan.
 */
export function TonightPanel({ recipes, dailyTarget }: Props) {
  const [plan, setPlan] = useState<Plan | null>(null)
  useEffect(() => {
    loadPlan().then(setPlan, () => setPlan({ schemaVersion: 1, entries: [] }))
  }, [])

  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes])
  if (!plan) return null

  const now = new Date()
  const today = isoLocal(now)
  const days = windowDays(now)
  // Dinners only: the front page is about tonight; lunches are in Veckan's own tab.
  const entryFor = new Map(plan.entries.filter((e) => !e.meal).map((e) => [e.date, e]))
  const dayName = (iso: string) => {
    const offset = Math.round((fromIso(iso).getTime() - fromIso(today).getTime()) / 86_400_000)
    return offset === 0 ? 'I kväll' : offset === 1 ? 'I morgon' : WEEKDAYS[fromIso(iso).getDay()]!
  }

  const [first, ...rest] = days
  const firstEntry = entryFor.get(first!)
  const recipe = firstEntry ? byId.get(firstEntry.recipeId) : undefined

  return (
    <section aria-label="Veckans middagar" className="flex flex-col gap-8">
      {recipe ? (
        <Hero
          label={`${dayName(first!)}, ${WEEKDAYS[fromIso(first!).getDay()]!.toLowerCase()} ${dateLabel(first!)}`}
          recipe={recipe}
          dailyTarget={dailyTarget}
        />
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-[28px] border-[1.5px] border-dashed border-rule bg-raised px-8 py-10">
          <p className="font-sans text-[1.05rem] text-ink-soft">
            {dayName(first!)}, {dateLabel(first!)}
          </p>
          <h1 className="wonk font-display text-[2.4rem] leading-tight font-semibold text-ink">
            Ingen middag vald än
          </h1>
          <a
            href={PLAN_HREF}
            className="mt-2 rounded-[14px] bg-accent px-5 py-3 font-sans font-semibold text-paper transition-opacity hover:opacity-90"
          >
            Välj i Veckan
          </a>
        </div>
      )}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {rest.map((date) => {
          const entry = entryFor.get(date)
          const dish = entry ? byId.get(entry.recipeId) : undefined
          const kcal = dish?.nutrition.perServing.kcal
          return (
            <li key={date}>
              <a
                href={dish ? recipeHref(dish.id) : PLAN_HREF}
                className={`flex h-full flex-col gap-1 rounded-[20px] px-4 py-3.5 transition-colors ${
                  dish
                    ? 'bg-raised shadow-[0_0_0_1px_var(--rule)] hover:shadow-[0_0_0_1.5px_var(--accent)]'
                    : 'border-[1.5px] border-dashed border-rule hover:border-accent'
                }`}
              >
                <span className="font-sans text-[0.85rem] text-ink-soft">{dayName(date)}</span>
                {dish ? (
                  <>
                    <span className="line-clamp-2 font-sans text-[0.95rem] leading-snug font-semibold text-ink">
                      {dish.title}
                    </span>
                    <span
                      className={`numerals mt-auto pt-1 font-sans text-[0.85rem] ${
                        bandVerdict(kcal!) === 'over' ? 'text-over' : 'text-teal'
                      }`}
                    >
                      {formatKcal(kcal!)} kcal
                    </span>
                  </>
                ) : (
                  <span className="font-sans text-[0.95rem] font-semibold text-accent">Välj rätt</span>
                )}
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Hero({ label, recipe, dailyTarget }: { label: string; recipe: Recipe; dailyTarget: number | null }) {
  const src = imageUrl(recipe)
  const kcal = recipe.nutrition.perServing.kcal
  const verdict = bandVerdict(kcal)
  const share = dailyTarget ? Math.min(100, (kcal / dailyTarget) * 100) : null

  return (
    <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-10">
      <a href={recipeHref(recipe.id)} className="block overflow-hidden rounded-[28px] bg-sunk">
        {src ? (
          <img src={src} alt={recipe.image?.alt ?? recipe.title} className="aspect-[4/3] w-full object-cover" />
        ) : (
          <div className="aspect-[4/3]" />
        )}
      </a>
      <div className="flex flex-col gap-4">
        <p className="font-sans text-[1.05rem] text-ink-soft">{label}</p>
        <h1 className="wonk font-display text-[clamp(2.2rem,5vw,3.3rem)] leading-[1.02] font-semibold text-balance text-ink">
          {recipe.title}
        </h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className={`bowl numerals px-6 pt-2 pb-3 font-sans text-[2.1rem] font-bold ${BOWL_CLASS[verdict]}`}>
            {formatKcal(kcal)} <span className="text-[1rem] font-medium">kcal</span>
          </span>
          <span className={`font-sans text-[0.95rem] ${verdict === 'over' ? 'text-over' : 'text-ink-soft'}`}>
            {bandText(kcal)}
          </span>
        </div>
        {share !== null && (
          <div>
            <div className="flex justify-between font-sans text-[0.85rem] text-ink-soft">
              <span>En portion av dagens budget</span>
              <span className="numerals">
                {formatKcal(kcal)} av {formatKcal(dailyTarget!)} kcal
              </span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-sunk">
              <div className="h-full rounded-full bg-salvia" style={{ width: `${share}%` }} />
            </div>
          </div>
        )}
        <div className="mt-1 flex flex-wrap gap-2.5">
          <a
            href={recipeHref(recipe.id)}
            className="rounded-[14px] bg-accent px-5 py-3 font-sans font-semibold text-paper transition-opacity hover:opacity-90"
          >
            Öppna receptet
          </a>
          <a
            href={PLAN_HREF}
            className="rounded-[14px] border-[1.5px] border-rule px-5 py-3 font-sans font-semibold text-ink transition-colors hover:border-accent"
          >
            Byt rätt
          </a>
        </div>
      </div>
    </div>
  )
}
