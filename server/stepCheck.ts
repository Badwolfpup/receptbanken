/**
 * What is wrong with a recipe's steps and clips: every {word} known, every clip one that can be drawn, with each
 * thing the dish can be eaten with and each meat it can be swapped for. For validate, and for what an AI has written.
 */
import { clipProblem, clipProblems, sideLook } from '../mobile/clips/recept.mjs'
import { cutsOf, meatRow, suits } from '../src/meat.ts'
import type { CatalogShelf, PantryIngredient, Recipe } from '../src/schema.ts'
import { withSide, writtenTab } from '../src/serving.ts'
import { SERVING_KINDS } from '../src/servingBase.ts'
import { isPlanned, plannedMoments, plannedSteps, sideOf } from '../src/stepPlan.ts'

export type StepData = { pantry: readonly PantryIngredient[]; shelves: readonly CatalogShelf[] }

/** `notes`: worth knowing, but nothing wrong (a clip that does not follow from those before it). */
export function checkSteps(recipe: Recipe, data: StepData): { problems: string[]; notes: string[] } {
  const problems = new Set<string>(), notes = new Set<string>()
  const written = writtenTab(recipe, data)
  if (recipe.serve && !written) problems.add('serve: inget att byta under Till servering')
  for (const { entry } of written && isPlanned(recipe) ? SERVING_KINDS : [{ entry: undefined }]) {
    const shown = withSide(recipe, entry, data)
    const small = plannedMoments(shown, data) ?? []
    const texts = [...plannedSteps(shown, 'ugn', data), ...plannedSteps(shown, 'airfryer', data), ...small].map((s) => s.text)
    for (const text of texts) if (/[{}]/.test(text)) problems.add(`okänd platshållare i steget "${text}"`)
    const look = sideLook(sideOf(shown, data)?.name) ?? undefined
    // One that cannot be drawn is wrong. One that does not follow from those before it (a sauce in no pan) is only
    // told of: the user moves the steps about, and the clip is shown all the same.
    for (const [i, m] of small.entries()) {
      for (const clip of m.clips ?? (m.clip ? [m.clip] : [])) {
        const why = clipProblem(clip, look)
        if (why) problems.add(`små steg ${i + 1}: ${why}${entry ? ` (med ${entry})` : ''}`)
      }
    }
    for (const message of clipProblems(small.map((m) => m.clip ?? null), look)) notes.add(message)
  }

  for (const [i, m] of (recipe.moments ?? []).entries()) {
    if (m.of?.some((k) => k >= recipe.steps.length)) problems.add(`små steg ${i + 1}: of pekar på ett steg som inte finns`)
  }

  // Clips chosen for ordinary steps: known ones. Whether each follows from the one before is not asked, since the
  // user puts them together by hand; one that does not is simply not shown.
  for (const step of [...recipe.steps, ...(recipe.airfryerSteps ?? [])]) {
    for (const clip of (typeof step === 'string' ? undefined : step.clips) ?? []) {
      const why = clipProblem(clip)
      if (why) problems.add(`klipp till steg: ${why}`)
    }
  }

  // …and with every kind of meat the picker would offer for it.
  const meat = meatRow(recipe.ingredients)
  if (recipe.swapMeat && !meat) problems.add('swapMeat: inget kött i receptet som finns i src/meat.ts')
  for (const cut of recipe.swapMeat && meat ? cutsOf(recipe.language ?? 'sv').filter((c) => suits(recipe, c)) : []) {
    const name = cut.re.source.replace(/^\^(\(majs\)\?)?|\$$/g, '').replace('.*', ', ')
    const shown = { ...recipe, ingredients: recipe.ingredients.map((r) => (r === meat ? { ...r, name } : r)) }
    const texts = [...plannedSteps(shown, 'ugn', data), ...plannedSteps(shown, 'airfryer', data), ...(plannedMoments(shown, data) ?? [])]
    for (const { text } of texts) if (/[{}]/.test(text)) problems.add(`okänd platshållare med ${cut.the}: "${text}"`)
  }
  return { problems: [...problems], notes: [...notes] }
}
