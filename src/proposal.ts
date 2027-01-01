/**
 * A recipe found in "Hitta recept", read by the program (server/propose.ts) and gone through by the
 * user (ImportView): every line as a thing the bank can count, with what was guessed said out loud.
 */

import { z } from 'zod'
import { kitchenOf } from './kitchen.ts'
import { language } from './language.ts'
import { ClipSpecSchema, MAKES_UNITS, PantryIngredientSchema, SlugSchema, type PantryIngredient } from './schema.ts'

/** Where a line's ingredient is: saved already, on a shelf, one of the country's everyday goods (src/goods.ts), or in its food table (`slv`: Livsmedelsverket's in Swedish, server/foodTable.ts in the others). All but the first are saved with the recipe. */
export const FromSchema = z.union([
  z.object({ saved: SlugSchema }),
  z.object({ shelf: SlugSchema, code: z.string().regex(/^\d+(_[A-Z]+)?$/) }),
  z.object({ good: z.string().regex(/^[A-Za-z]+-\d+$/) }),
  z.object({ slv: z.number().int().positive(), name: z.string().min(1).max(80), category: z.string().min(1).max(40) }),
])
export type From = z.infer<typeof FromSchema>

const WeighsSchema = z.object({ unit: z.string().min(1).max(20), grams: z.number().positive().max(20_000), guessed: z.boolean() })

/** Something the bank lacks, by its name alone: in the recipe and on the shopping list, but not counted. */
export const FreeSchema = z.object({ name: z.string().trim().min(1).max(80), quantity: z.number().positive().max(100_000), unit: z.string().min(1).max(20) })
export type Free = z.infer<typeof FreeSchema>

/** One way to read a line. `entry` is what `from` will be, so the page can count it before it is saved. */
export const ReadingSchema = z.object({
  from: FromSchema,
  entry: PantryIngredientSchema,
  quantity: z.number().positive(),
  unit: z.string().min(1),
  /** What one of `unit` weighs, given when the ingredient could not be counted in it; `entry` has it, and it is saved with the recipe. */
  weighs: WeighsSchema.optional(),
})
export type Reading = z.infer<typeof ReadingSchema>

const ProposedRowSchema = z.object({
  key: z.string(),
  /** The line as the recipe has it. */
  raw: z.string(),
  /** What the line calls it, without amount and how it is cut: what a lasting swap is remembered by. */
  term: z.object({ key: z.string(), text: z.string() }),
  section: z.string().optional(),
  /** Null when nothing was found, or the amount could not be read. */
  reading: ReadingSchema.nullable(),
  /** Chosen from the list by the user when they wrote it, so there is nothing to ask or to guess. */
  chosen: z.literal(true).optional(),
  free: FreeSchema.optional(),
  /** What the program is not sure of: "gissad vikt", "liknande vara". */
  guess: z.string().optional(),
  /** Asked when the line can be read in more than one way, or in none. */
  question: z.string().optional(),
  /** The ways, the likeliest first; `reading` is it. */
  ways: z.array(z.object({ label: z.string(), reading: ReadingSchema })).default([]),
})
export type ProposedRow = z.infer<typeof ProposedRowSchema>

/** The clips of each step, null for one where nothing is decided; null when that goes for them all. */
export const StepClipsSchema = z.array(z.array(ClipSpecSchema).max(8).nullable()).max(400).nullable().default(null)

export const ProposalSchema = z.object({
  slug: z.string(),
  /** Read off a page the user pasted the address of, or typed in by them (src/written.ts); null from ReceptAPI. */
  written: z.enum(['page', 'own']).nullable().default(null),
  title: z.string(),
  description: z.string(),
  servings: z.number().int().positive(),
  prepMinutes: z.number().int().min(0),
  cookMinutes: z.number().int().min(0),
  tags: z.array(z.string()),
  cuisine: z.string().nullable(),
  source: z.object({ name: z.string(), url: z.string() }).nullable(),
  /** `meal` is fitted to the calories, `other` only to the portions, `bake` (a cake, a dessert) not at all. */
  kind: z.enum(['meal', 'other', 'bake']),
  /** How many it makes, if it is baked. Not `sure`: only the portions were said. */
  makes: z.object({ count: z.number().int().positive(), unit: z.enum(MAKES_UNITS), sure: z.boolean() }),
  rows: z.array(ProposedRowSchema),
  /** Lines without an amount: into the notes. */
  toTaste: z.array(z.string()),
  /** Lines with one, of something the bank lacks and that has next to no calories: into the notes as written. */
  uncounted: z.array(z.string()),
  steps: z.array(z.string()),
  clips: StepClipsSchema,
})
export type Proposal = z.infer<typeof ProposalSchema>

/** What the page sends back: the recipe as the user left it. */
export const AcceptSchema = z.object({
  slug: z.string().min(1).max(200),
  title: z.string().min(1).max(200),
  servings: z.number().int().min(1).max(100),
  /** Baking or a dessert: what `servings` counts. Null for a dish. */
  makes: z.enum(MAKES_UNITS).nullable().default(null),
  rows: z
    .array(
      z.union([z.object({
        from: FromSchema,
        quantity: z.number().positive(),
        unit: z.string().min(1).max(20),
        section: z.string().min(1).max(80).optional(),
        /** Asked when the ingredient could not be counted in the measure chosen; saved on it. */
        weighs: WeighsSchema.optional(),
      }), z.object({ free: FreeSchema, section: z.string().min(1).max(80).optional() })]),
    )
    .min(1)
    .max(100),
  /** Swaps to be made by themselves from now on. */
  always: z.array(z.object({ key: z.string().min(1).max(200), text: z.string().min(1).max(200), from: FromSchema })).max(100).default([]),
  steps: z.array(z.union([z.string().min(1).max(4000), z.object({ text: z.string().min(1).max(4000), clips: z.array(ClipSpecSchema).max(8) })])).min(1).max(60),
  /** Said in the recipe's notes: what was changed, and what is not counted. */
  notes: z.string().max(4000),
})
export type Accept = z.input<typeof AcceptSchema>

const COUNTED =
  /(?<![\d,.])(\d+(?:[.,]\d+)?|[½¼¾]|två|tre|fyra|fem|sex|sju|åtta|nio|tio|tolv)\s*(?:(?:-|–|till)\s*\d+\s*)?(?:[a-zåäö]+a\s+)?(dl|msk|tsk|krm|g|gram|kg|ml|cl|liter|st|ägg|[a-zåäö]*(?:biffar|bollar|bullar|järpar|plättar|pannkakor|portioner|tallrikar|skålar|filéer|klubbor|burgare|spett|rullar|tortillas|bröd|knippen))(?![a-zåäö])/i

/** A step that counts something ("forma 8 biffar"): true for the original's portions only. Never a time, a temperature or a length. */
export const countsSomething = (step: string): string | null => (kitchenOf(language())?.counted ?? COUNTED).exec(step)?.[0] ?? null

/** The ingredient as it will be saved, from an entry already in the bank. */
export const savedReading = (entry: PantryIngredient, quantity: number, unit: string): Reading => ({ from: { saved: entry.id }, entry, quantity, unit })
