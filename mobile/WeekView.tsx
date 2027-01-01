import { MEALS, type Meal, type PlanEntry, type Recipe } from '../src/schema.ts'
import { formatMakes } from '../src/baking.ts'
import { usualPortions } from '../src/settings.ts'
import type { Choice } from './plan.ts'
import { say } from '../src/language.ts'

export type WeekDay = { date: string; label: string; sub: string }

type Props = {
  /** Middag or Lunch: the days and entries below are that meal's. */
  meal: Meal
  onMeal: (meal: Meal) => void
  days: readonly WeekDay[]
  entries: ReadonlyMap<string, PlanEntry>
  someday: readonly Choice[]
  byId: ReadonlyMap<string, Recipe>
  image: (file: string) => string
  /** "med ris" under a dish whose base was swapped. */
  sideNote: (side: string | undefined) => string | null
  /** The dish's title with the side chosen for it: "Kalops med ris och rödbetor". */
  sideTitle: (recipe: Recipe, side: string | undefined) => string
  shopping: (key: string) => boolean
  onToggleShop: (key: string) => void
  onOpenDay: (date: string) => void
  onPickDay: (date: string) => void
  onOpenSomeday: (recipeId: string) => void
  onAdd: () => void
}

const portionsLabel = (n: number, recipe?: Recipe) => formatMakes(n, recipe?.makes ?? 'portioner')

/**
 * Veckan, the phone's start page: the first day large (tonight's or today's
 * dinner), the rest of the week, then the dishes for "Någon dag". Each dish has a
 * Handla tick for the shopping list. A switch at the top shows the lunches instead
 * (2026-12-05, the user: lunch now and then, otherwise the same); "Någon dag"
 * is the same under both. The extra varor are under Handla (2026-12-29).
 */
export function WeekView(props: Props) {
  const { days, entries, someday, byId, image, sideNote, sideTitle, shopping, onToggleShop } = props
  /** The side as a note only when the title does not already say it. */
  const noteFor = (recipe: Recipe | undefined, side: string | undefined) =>
    recipe && sideTitle(recipe, side) !== recipe.title ? null : sideNote(side)

  const shopTick = (key: string) => {
    const on = shopping(key)
    return (
      <button
        type="button"
        onClick={() => onToggleShop(key)}
        aria-pressed={on}
        className="flex shrink-0 flex-col items-center gap-0.5 px-1 font-sans text-[0.62rem] tracking-[0.08em] text-ink-faint uppercase"
      >
        <span
          className={`flex size-7 items-center justify-center border text-[0.95rem] ${
            on ? 'border-ink bg-ink text-paper' : 'border-ink-faint text-transparent'
          }`}
        >
          ✓
        </span>
        {say('Handla')}
      </button>
    )
  }

  const dish = (recipe: Recipe | undefined, title: string, meta: string, onOpen: () => void, large: boolean) => (
    <button type="button" onClick={onOpen} className={`min-w-0 flex-1 text-left ${large ? '' : 'flex items-center gap-3'}`}>
      {recipe?.image ? (
        <img
          src={image(recipe.image.file)}
          alt=""
          className={large ? 'aspect-[16/9] w-full bg-rule object-cover' : 'size-14 shrink-0 bg-rule object-cover'}
        />
      ) : (
        <span className={large ? 'block aspect-[16/9] w-full bg-rule/40' : 'size-14 shrink-0 bg-rule/40'} />
      )}
      <span className={`block min-w-0 ${large ? 'mt-2' : ''}`}>
        <span
          className={`line-clamp-2 leading-snug text-ink ${
            large ? 'wonk font-display text-[1.45rem] font-semibold' : 'font-sans text-[0.95rem]'
          }`}
        >
          {recipe ? title : say('{0} (borttaget)', title)}
        </span>
        <span className="block font-sans text-[0.75rem] text-ink-faint">{meta}</span>
      </span>
    </button>
  )

  return (
    <>
      <div className="mb-2 grid grid-cols-2 border border-ink" role="radiogroup" aria-label={say('Måltid')}>
        {MEALS.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={props.meal === m}
            onClick={() => props.onMeal(m)}
            className={`py-2.5 font-sans text-[0.9rem] ${props.meal === m ? 'bg-ink text-paper' : 'text-ink'} [&:not(:first-child)]:border-l [&:not(:first-child)]:border-ink`}
          >
            {m === 'lunch' ? say('Lunch') : say('Middag')}
          </button>
        ))}
      </div>
      {byId.size === 0 && <p className="mt-3 mb-1 font-sans text-[1rem] leading-relaxed text-ink">{props.meal === 'lunch' ? say('Inga luncher valda än.') : say('Inga middagar valda än.')} {say('Du väljer bland dina recept, så lägg till ett först.')}</p>}
      <ol>
        {days.map((day, index) => {
          const entry = entries.get(day.date)
          const recipe = entry ? byId.get(entry.recipeId) : undefined
          const large = index === 0 && entry !== undefined
          const meta = entry
            ? [portionsLabel(entry.portions ?? usualPortions(), recipe), noteFor(recipe, entry.side)].filter(Boolean).join(' · ')
            : ''
          return (
            <li key={day.date} className={`border-b border-rule py-3 ${large ? 'pt-1' : ''}`}>
              <p className={`font-sans ${large ? 'mb-2 text-[0.72rem] tracking-[0.18em] text-accent uppercase' : 'sr-only'}`}>
                {day.label} · {day.sub}
              </p>
              <div className={`flex gap-3 ${large ? 'items-start' : 'items-center'}`}>
                {!large && (
                  <span className="w-14 shrink-0 font-sans">
                    <span className="block text-[0.9rem] font-semibold text-ink">{day.label}</span>
                    <span className="block text-[0.7rem] text-ink-faint">{day.sub}</span>
                  </span>
                )}
                {entry ? (
                  <>
                    {dish(recipe, recipe ? sideTitle(recipe, entry.side) : entry.title, meta, () => props.onOpenDay(day.date), large)}
                    {recipe && shopTick(`${props.meal === 'lunch' ? 'l' : 'd'}:${day.date}`)}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => props.onPickDay(day.date)}
                    className="flex h-14 min-w-0 flex-1 items-center border border-dashed border-ink-faint/60 px-3 font-sans text-[0.9rem] text-ink-faint"
                  >
                    {say('Välj rätt…')}
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      <h2 className="mt-8 border-b border-ink pb-1.5 font-display text-lg font-medium text-ink">{say('Någon dag')}</h2>
      {someday.length === 0 && (
        <p className="mt-2 font-sans text-[0.8rem] text-ink-faint">{say('Rätter du vill laga men inte har gett en dag än.')}</p>
      )}
      <ul>
        {someday.map((choice) => {
          const recipe = byId.get(choice.recipeId)
          const meta = [portionsLabel(choice.portions, recipe), noteFor(recipe, choice.side)].filter(Boolean).join(' · ')
          return (
            <li key={choice.recipeId} className="flex items-center gap-3 border-b border-rule py-3">
              {dish(recipe, recipe ? sideTitle(recipe, choice.side) : choice.recipeId, meta, () => props.onOpenSomeday(choice.recipeId), false)}
              {recipe && shopTick(`r:${choice.recipeId}`)}
            </li>
          )
        })}
      </ul>
      <button
        type="button"
        onClick={props.onAdd}
        className="mt-4 w-full border border-ink py-3 font-sans text-[0.9rem] text-ink"
      >
        {say('+ Lägg till recept')}
      </button>

    </>
  )
}
