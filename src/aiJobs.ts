/** What the AI is doing and what it has cost, as the server says it and the pages show it. */
import { z } from 'zod'
import { say } from './language.ts'
import { SlugSchema, type PantryIngredient, type Recipe } from './schema.ts'

/** The highest a month can be set to, in dollars. */
export const MOST = 100

const PictureSchema = z.object({ type: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().min(1) })

/** Where the recipe is: one found or fetched already, a page, or what the user has written and photographed. */
export const AiAskSchema = z.object({
  from: z.union([
    z.object({ slug: z.string().min(1).max(300) }).strict(),
    z.object({ url: z.string().min(1).max(4000) }).strict(),
    z.object({ text: z.string().max(30_000), pictures: z.array(PictureSchema).max(4) }).strict(),
  ]),
  /** Mat, or Bakning och dessert: the user's to say, not the AI's. */
  baked: z.boolean(),
  wish: z.string().trim().max(300).default(''),
})
export type AiAsk = z.input<typeof AiAskSchema>
/** "Ändra receptet": what is asked of one in the bank, any of it together. */
export const AiChangeSchema = z
  .object({
    recipeId: SlugSchema,
    lighter: z.boolean(),
    /** A saved vara, and for Köttfärs how much of it is nötfärs. */
    meat: z.object({ id: SlugSchema, beefPercent: z.number().int().min(0).max(100).nullable() }).nullable(),
    slow: z.boolean(),
    wish: z.string().trim().max(300),
  })
  .refine((c) => c.lighter || c.meat !== null || c.slow || c.wish !== '')
export type AiChangeAsk = z.infer<typeof AiChangeSchema>
/** Where the finished proposal goes: in place of the recipe, or beside it. */
export const SAVE_AS = ['byt', 'ny'] as const
export type SaveAs = (typeof SAVE_AS)[number]

export type AiPicture = z.infer<typeof PictureSchema>

export type AiJob = {
  id: string
  /** Empty until the recipe has a name. */
  title: string
  stage: 'waits' | 'reads' | 'goods' | 'clips' | 'done' | 'failed'
  startedAt: number
  seconds: number | null
  dollars: number
  error: string | null
  recipeId: string | null
  /** What the user should look at: a vara that is missing, calories outside the goal. */
  check: string[]
  /** What is being looked for now. */
  looking: string[]
  /** Varor fetched for it and saved. */
  added: AddedGoods[]
  /** One of the bank's recipes changed: done, it waits for the user to save it or throw it away, and `recipeId` says that it is saved. */
  change?: { ask: AiChangeAsk; proposal: Recipe | null; /** Fetched for it, saved with it. */ goods: PantryIngredient[] }
}

export type AddedGoods = { id: string; name: string; from: string; kcal: number }

/** Keys of other services, which do without: Pexels for photos of dishes, USDA mostly for spices. */
export const OTHER_KEYS = ['pexels', 'usda'] as const
export type OtherKey = (typeof OTHER_KEYS)[number]

export type AiCall = { at: string; what: string; dollars: number }
export type AiStatus = {
  /** False where the program has no AI of its own: everyone's but the user's (2026-12-30). */
  on: boolean
  /** There is a key. */
  ready: boolean
  ceiling: number
  /** Dollars this month, on this device. */
  spent: number
  calls: AiCall[]
  /** `here`: pasted in Inställningar. `file`: the project's own .env, on the computer it is built on. */
  keys: Record<OtherKey, 'here' | 'file' | null>
  jobs: AiJob[]
}

/** What is asked and paid for, as it is named in lists. */
export const jobName = (job: AiJob): string => (job.change && job.title ? say('Ändring: {0}', job.title) : job.title)

export const working = (job: AiJob): boolean => job.stage !== 'done' && job.stage !== 'failed'
