import { useEffect, useState } from 'react'
import { loadIngredients, loadRecipes, saveRecipe } from '../api.ts'
import { choose, openChoices, settle } from '../choices.ts'
import { formatKcal } from '../format.ts'
import { say } from '../language.ts'
import { hearOutside, onOutside } from '../outside.ts'
import type { PantryIngredient, Recipe } from '../schema.ts'

type Props = { recipe: Recipe; pantry: readonly PantryIngredient[]; onChange: (recipe: Recipe) => Promise<void>; className?: string }

/** The original's vara or what the AI would take instead (src/choices.ts). There until "Klart" is pressed. */
export function ChoiceBox({ recipe, pantry, onChange, className = '' }: Props) {
  const [saving, setSaving] = useState(false)
  const open = openChoices(recipe, pantry)
  if (open.length === 0) return null
  const change = async (next: Recipe) => {
    setSaving(true)
    try {
      await onChange(next)
    } finally {
      setSaving(false)
    }
  }
  const { kcal } = recipe.nutrition.perServing
  return (
    <section aria-label={say('Att välja')} className={`rounded-[18px] bg-raised px-5 py-4 font-sans text-ink shadow-[0_0_0_1.5px_var(--accent)] ${className}`}>
      <h2 className="text-[1.15rem] leading-snug font-semibold">{say('Vilket vill du ha?')}</h2>
      <p className="mt-1 text-[1rem] leading-relaxed text-ink-soft">{say('Ingredienserna, kalorierna och stegen följer det du väljer.')}</p>
      <ul className="mt-3 space-y-4">
        {open.map(({ choice, index }) => (
          <li key={index}>
            <div role="radiogroup" aria-label={choice.options[0]!.name} className="flex flex-wrap gap-2">
              {choice.options.map((option, i) => {
                const on = i === choice.now
                const more = on ? 0 : Math.round(choose(recipe, index, i, pantry).nutrition.perServing.kcal - kcal)
                const small = [
                  i === 0 && say('originalet'),
                  option.pantryId === null ? say('räknas inte') : more !== 0 && (more > 0 ? say('{0} kcal mer', formatKcal(more)) : say('{0} kcal mindre', formatKcal(-more))),
                ].filter(Boolean).join(', ')
                return (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={saving}
                    onClick={() => void (on || change(choose(recipe, index, i, pantry)))}
                    className={`min-h-12 rounded-[12px] border px-4 py-1.5 text-left text-[1rem] leading-snug ${on ? 'border-accent bg-accent text-paper' : 'border-ink-soft text-ink hover:border-ink'}`}
                  >
                    <span className="block font-semibold">{option.name}</span>
                    {small && <span className={`numerals block text-[0.9rem] ${on ? '' : 'text-ink-soft'}`}>{small}</span>}
                  </button>
                )
              })}
            </div>
          </li>
        ))}
      </ul>
      <button type="button" disabled={saving} onClick={() => void change(settle(recipe))} className="mt-4 min-h-12 rounded-[14px] border border-ink-soft px-5 text-[1rem] font-semibold hover:border-ink">{say('Klart, behåll så')}</button>
    </section>
  )
}

/** The same on the card of a recipe the AI has just made, which has nothing but its name. */
export function ChoicesOf({ recipeId }: { recipeId: string }) {
  const [read, setRead] = useState<{ recipe: Recipe; pantry: PantryIngredient[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const load = () => Promise.all([loadRecipes(), loadIngredients()]).then(([{ recipes }, pantry]) => {
      const recipe = recipes.find((r) => r.id === recipeId)
      if (recipe) setRead({ recipe, pantry })
    }, (e: Error) => setError(e.message))
    void load()
    // A photo or a vara changed on the same card must not be saved over with the recipe as it was.
    return onOutside((paths) => (!paths || paths.includes(`data/recipes/${recipeId}.json`)) && void load())
  }, [recipeId])
  if (!read) return error && <p className="mt-2 text-[1rem]">{error}</p>
  const onChange = async (next: Recipe) => {
    try {
      const recipe = await saveRecipe(next)
      setRead({ ...read, recipe })
      setError(null)
      hearOutside([`data/recipes/${recipe.id}.json`])
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <>
      <ChoiceBox recipe={read.recipe} pantry={read.pantry} onChange={onChange} className="mt-3.5" />
      {error && <p role="alert" className="mt-2 text-[1rem]">{error}</p>}
    </>
  )
}
