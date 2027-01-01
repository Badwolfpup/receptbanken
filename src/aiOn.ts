import { MODEL } from './aiModels.ts'
import { isBreakfast } from './breakfast.ts'
import { desktop } from './desktop.ts'
import { onPhone } from './onPhone.ts'

/**
 * Two versions of one program (2026-12-31, the user). The finished one, to download, has no AI: all is done by hand, and
 * only a box on the first page and a line in Inställningar say what it could be. The one an AI has built out of the
 * project has it, and takes for granted that it is used. Known at once, unlike whether there is a key (src/ai.ts).
 */
export const aiOn: boolean = MODEL !== '' && (onPhone ? import.meta.env.VITE_UTAN_AI !== '1' : (desktop?.ai ?? true))

/** Frukost has to be set up by an AI, so without one there is no such page, and a breakfast is a recipe among the others. */
export const onBreakfastPage = (recipe: { tags: readonly string[] }): boolean => aiOn && isBreakfast(recipe)
