/** A recipe's ordinary steps and their clips: what is chosen, what is only suggested, and how a choice is kept. */
import { suggestClips } from './clipSuggest.ts'
import { LOOK_WORDS, SCENE_WORDS, looksOfName } from './clipWords.ts'
import type { Method } from './method.ts'
import type { ClipSpec, Recipe, Step } from './schema.ts'
import type { PlannedStep } from './stepPlan.ts'
import { inSentence, say, word } from './language.ts'

export type StepClipState = {
  clips: readonly ClipSpec[]
  /** `side`: the step comes with what the dish is eaten with, clip and all. */
  state: 'chosen' | 'suggested' | 'side' | 'none'
}

/** Meat as it is bought: a clip of one the recipe no longer has (Byt) is not shown. */
const BOUGHT = new Set(['kycklingfile', 'kyckling', 'klubba', 'laxfile', 'laxbit', 'lax', 'fiskfile', 'fisk', 'biff', 'notkott', 'flaskkotlett', 'flask'])

/** Only Swedish steps are read; in English each clip is chosen by hand (2026-12-29, the user). */
export const canSuggest = (recipe: Pick<Recipe, 'language'>): boolean => (recipe.language ?? 'sv') === 'sv'

/**
 * The clips of the steps shown. A fetched recipe has suggestions without asking; one of the user's own only when
 * `ask` is set (2026-12-29, the user: never automatically there).
 */
export function clipsOf(recipe: Pick<Recipe, 'ingredients' | 'origin' | 'language'>, steps: readonly PlannedStep[], method: Method, ask = false): StepClipState[] {
  const names = recipe.ingredients.map((i) => i.name)
  const has = new Set(names.flatMap(looksOfName))
  const still = (c: ClipSpec) => !c.what?.split('+').some((l) => BOUGHT.has(l) && !has.has(l))
  const read = canSuggest(recipe) && (ask || recipe.origin) && steps.some((s) => !s.clips && !s.clip) ? suggestClips(steps.map((s) => s.text), names, method) : null
  return steps.map((s, i) => {
    if (s.clip) return { clips: [s.clip], state: 'side' }
    if (s.clips) return { clips: s.clips.filter(still), state: 'chosen' }
    const clips = read?.[i] ?? []
    return { clips, state: clips.length ? 'suggested' : 'none' }
  })
}

/** The recipe with these steps' clips decided; undefined leaves a step to the suggestions again. */
export function withClips(recipe: Recipe, method: Method, changes: ReadonlyMap<number, readonly ClipSpec[] | undefined>): Recipe {
  const key = method === 'airfryer' && recipe.airfryerSteps ? 'airfryerSteps' : 'steps'
  const next = recipe[key]!.map((step, i): Step => {
    if (!changes.has(i)) return step
    const { clips: _, ...rest } = typeof step === 'string' ? { text: step, clips: undefined } : step
    const clips = changes.get(i)
    if (clips) return { ...rest, clips: [...clips] }
    return Object.keys(rest).length === 1 ? rest.text : rest
  })
  return { ...recipe, [key]: next }
}

/** "Hacka: gul lök". */
export function clipName({ scene, what }: ClipSpec): string {
  const label = word(SCENE_WORDS[scene]?.label ?? scene)
  const foods = (what ?? '').split('+').filter(Boolean).map((l) => (l === 'till-servering' ? say('tillbehöret') : inSentence(word(LOOK_WORDS[l] ?? l, 1))))
  return foods.length ? `${label}: ${foods.join(', ')}` : label
}
