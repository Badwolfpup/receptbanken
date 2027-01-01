import { z } from 'zod'
import { SlugSchema } from './schema.ts'
import { LANGUAGES, say } from './language.ts'

const Kcal = z.number().int().min(100).max(3000)
/** What a word in a recipe always means here: the word as it was written, and the saved ingredient. */
const WordsSchema = z.record(z.string().min(1), z.object({ text: z.string().min(1), id: SlugSchema }))
const BandSchema = z.object({ min: Kcal, max: Kcal }).refine((b) => b.min < b.max, () => ({ message: say('Från ska vara mindre än till.') }))

const AiSchema = z.string().trim().min(1).max(30).nullable()

/** data/installningar.json. What is missing has its default, so an older file still reads. */
export const SettingsSchema = z.object({
  schemaVersion: z.literal(1),
  /** The first page has been answered (components/FirstRun.tsx). */
  begun: z.boolean().default(false),
  /** The program's words, numbers and dates. What is in the bank stays in the language it was written in. */
  language: z.enum(LANGUAGES).default('sv'),
  /** How many portions they cook: what a recipe opens at, a day in Veckan counts, and one from elsewhere is made to. A family's four to begin with. */
  portions: z.number().int().min(1).max(12).default(4),
  /** Calories a portion of a main meal should land within; null for someone who has no such goal. */
  band: BandSchema.nullable().default({ min: 600, max: 750 }),
  /** Not null: "Spara till min AI" is shown in Hitta recept, for whoever has an AI work on the bank's files. Its name was kept here before, and an older program still shows it. */
  ai: AiSchema.default('Claude'),
  /** Swaps the user has said should always be made when a recipe is added. */
  words: WordsSchema.default({}),
})
export type Settings = z.infer<typeof SettingsSchema>

export const SettingsChangeSchema = z.object({ language: z.enum(LANGUAGES), portions: z.number().int().min(1).max(12), band: BandSchema.nullable(), ai: AiSchema, words: WordsSchema }).partial()
