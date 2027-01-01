import { askCount } from '../ask.ts'
import { batchOf, formatMakes, withBatch } from '../baking.ts'
import { say } from '../language.ts'
import type { Recipe } from '../schema.ts'

/** How much a batch is, and a way to make it another size (2026-12-31, the user: recipes are made for larger company than theirs). */
export function BatchSize({ recipe, onChange }: { recipe: Recipe; onChange: (recipe: Recipe) => void }) {
  const unit = recipe.makes!
  const now = batchOf(recipe)
  const original = formatMakes(recipe.servings, unit)
  const change = async () => {
    const count = await askCount(say('Hur mycket är en sats?'), say('Originalet är {0}. Mängderna räknas om, och receptet öppnas så från och med nu.', original), { st: say('st'), bitar: say('bitar'), portioner: say('portioner') }[unit], now, 100)
    if (count !== null && count !== now) onChange(withBatch(recipe, count))
  }
  return (
    <p className="font-sans text-[1rem] text-ink">
      {say('En sats är {0}', formatMakes(now, unit))}{now !== recipe.servings && say(', originalet {0}', original)}.{' '}
      <button type="button" onClick={() => void change()} className="min-h-11 font-semibold text-accent underline underline-offset-4">{say('Ändra satsen')}</button>
    </p>
  )
}
