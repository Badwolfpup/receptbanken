import { z } from 'zod'
import { LANGUAGES, say } from './language.ts'

/**
 * Single source of truth for recipe data. Imported by both the React app and the
 * Node scripts in `scripts/`, so the CLI write path and the UI write path can
 * never disagree about what a valid recipe looks like.
 */

export const SCHEMA_VERSION = 1

/** Rounding used everywhere nutrition is computed. One decimal place. */
export const round1 = (n: number): number => Math.round(n * 10) / 10

// ---------------------------------------------------------------------------
// Nutrients
// ---------------------------------------------------------------------------

/**
 * Macros are required — a recipe without them is useless. Micros are optional
 * because USDA coverage is patchy, especially in the Branded dataset. `null`
 * means "USDA had no value", which is deliberately distinct from `0`.
 */
export const NutrientsSchema = z.object({
  kcal: z.number().min(0),
  protein: z.number().min(0),
  carbs: z.number().min(0),
  fat: z.number().min(0),
  fiber: z.number().min(0).nullable().default(null),
  sugar: z.number().min(0).nullable().default(null),
  satFat: z.number().min(0).nullable().default(null),
  sodium: z.number().min(0).nullable().default(null),
})
export type Nutrients = z.infer<typeof NutrientsSchema>

export const MACRO_KEYS = ['kcal', 'protein', 'carbs', 'fat'] as const
export const OPTIONAL_NUTRIENT_KEYS = ['fiber', 'sugar', 'satFat', 'sodium'] as const
export const NUTRIENT_KEYS = [...MACRO_KEYS, ...OPTIONAL_NUTRIENT_KEYS] as const
export type NutrientKey = (typeof NUTRIENT_KEYS)[number]

// ---------------------------------------------------------------------------
// Ingredients
// ---------------------------------------------------------------------------

/**
 * Where the nutrition numbers came from.
 *
 * 'Livsmedelsverket' is the Swedish Food Agency's Livsmedelsdatabasen — the
 * preferred source since 2026-09-10, because it describes the food actually in
 * a Swedish shop (blandfärs 50/50, falukorv, hushållsost) rather than the
 * nearest American stand-in. The other four are USDA FoodData Central
 * datasets, in descending order of trustworthiness for generic ingredients;
 * USDA is still used where Livsmedelsverket has no record (spices, some
 * packaged goods). `null` means filled in by hand.
 *
 * 'Willys' is the label on the actual product, read from willys.se's shop
 * JSON — for branded goods (sauces, sausage, bread, cheese), where a table
 * value can be off by a factor of two. The numeric part of the product code
 * is stored ("100008803" of "100008803_ST").
 *
 * The id lives in `fdcId` for every source, including Livsmedelsverket's
 * livsmedelsnummer and the Willys product number. Renaming the field would touch every recipe on disk for
 * no gain; the pair (fdcDataType, fdcId) is the identity. The two id spaces
 * do not overlap in practice — Livsmedelsverket numbers run to ~7 500, USDA's
 * start above 160 000 — but nothing relies on that.
 *
 * 'Citygross' (2026-11-28) is the label at Citygross, for what Willys does not sell: the same
 * Axfood product codes (Garant Kapris is 101274037_ST at both), read from citygross.se's own
 * search JSON (scripts/lib/citygross.ts). A product on Willys stays a Willys entry.
 *
 * 'Blandning' (2026-11-01) is not a source but a saved ingredient computed from two
 * others: Köttfärs, any share of nötfärs and fläskfärs (`blend` on the entry,
 * `beefPercent` on the row; src/blend.ts). Nothing fetches it; fdcId is a number of its own.
 *
 * 'CoFID' (2026-12-31) is the British food table, which comes with the English version (server/livsmedel/): fdcId is its
 * code as a number and a last figure, since penne and fusilli are one record. 'USDA' is the same for the few everyday goods
 * CoFID lacks (src/sprak/varor/). 'Morrisons' and 'Open Food Facts' are to the English version what Willys is here; the
 * latter's fdcId is the EAN.
 *
 * 'BLS' (Germany), 'Ciqual' (France), 'BEDCA' (Spain) and 'BDA' (Italy) are the same for the other languages, the last two
 * asked at their own sites (server/foodTable.ts); 'Knuspr', 'Auchan', 'Consum' and 'Tigros' the shops there (src/shops.ts).
 *
 * 'Egen' (2026-12-29) is a vara the user added from its packet (src/ownFood.ts); fdcId is when, in seconds.
 */
export const FdcDataTypeSchema = z
  .enum(['Livsmedelsverket', 'Willys', 'Citygross', 'CoFID', 'BLS', 'Ciqual', 'BEDCA', 'BDA', 'USDA', 'Morrisons', 'Knuspr', 'Auchan', 'Consum', 'Tigros', 'Open Food Facts', 'Blandning', 'Egen', 'Foundation', 'SR Legacy', 'Survey (FNDDS)', 'Branded', 'Experimental'])
  .nullable()
export type FdcDataType = z.infer<typeof FdcDataTypeSchema>

/** The food tables of the other languages, each as it asks to be named. */
const TABLE_PAGES = {
  CoFID: { page: 'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid', label: 'CoFID (McCance and Widdowson)' },
  BLS: { page: 'https://blsdb.de', label: 'Bundeslebensmittelschlüssel 4.0 (Max Rubner-Institut)' },
  Ciqual: { page: 'https://ciqual.anses.fr', label: 'Table Ciqual 2025 (Anses)' },
  BEDCA: { page: 'https://www.bedca.net/bdpub/', label: 'BEDCA (AESAN)' },
  BDA: { page: 'https://bda.ieo.it', label: 'BDA (Istituto Europeo di Oncologia)' },
} as const
export type FoodTable = keyof typeof TABLE_PAGES
export const FOOD_TABLES = Object.keys(TABLE_PAGES) as readonly FoodTable[]
export const isFoodTable = (source: FdcDataType): source is FoodTable => source !== null && source in TABLE_PAGES

/** Link to the source record, for the audit trail in the UI. */
export function sourceUrl(dataType: FdcDataType, id: number): string {
  if (dataType === 'Blandning' || dataType === 'Egen') return ''
  if (dataType !== null && dataType in TABLE_PAGES) return TABLE_PAGES[dataType as FoodTable].page
  if (dataType === 'USDA') return `https://fdc.nal.usda.gov/food-details/${Math.floor(id / 10)}/nutrients`
  if (dataType === 'Livsmedelsverket') return `https://soknaringsinnehall.livsmedelsverket.se/Home/FoodDetails/${id}`
  if (dataType === 'Willys') return `https://www.willys.se/produkt/${id}_ST`
  if (dataType === 'Morrisons') return `https://groceries.morrisons.com/products/${id}`
  if (dataType === 'Knuspr') return `https://www.knuspr.de/${id}`
  if (dataType === 'Auchan') return `https://www.auchan.fr/recherche?text=${id}`
  if (dataType === 'Consum') return `https://tienda.consum.es/es/p/p/${id}`
  if (dataType === 'Tigros') return `https://www.tigros.it/search?q=${id}`
  if (dataType === 'Open Food Facts') return `https://world.openfoodfacts.org/product/${String(id).padStart(13, '0')}`
  if (dataType === 'Citygross') return `https://www.citygross.se/sok?Q=${id}`
  return `https://fdc.nal.usda.gov/food-details/${id}/nutrients`
}

/** Short label for the source, e.g. "Livsmedelsverket 2499" or "SR Legacy 173856". */
export const sourceLabel = (dataType: FdcDataType, id: number): string =>
  dataType === 'Egen' ? say('Egen vara') : isFoodTable(dataType) ? TABLE_PAGES[dataType].label : `${dataType ?? say('okänd källa')} ${dataType === 'USDA' ? Math.floor(id / 10) : id}`

/** Lowercase kebab-case; also the filename stem and the URL segment. */
export const SlugSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be lowercase kebab-case')

export const IngredientSchema = z.object({
  /** As written in the recipe, e.g. "yellow onion". */
  name: z.string().min(1),
  quantity: z.number().positive(),
  /** "g", "ml", "tbsp", "clove", "medium" ... validated against the units table, not here. */
  unit: z.string().min(1),

  /** Everything downstream is computed from this. */
  grams: z.number().min(0),
  /** How `grams` was arrived at. Kept so a wrong number can be traced to its assumption. */
  conversionNote: z.string().min(1),

  /** The source record this was priced against (see FdcDataTypeSchema). Null when entered by hand. */
  fdcId: z.number().int().positive().nullable(),
  fdcDataType: FdcDataTypeSchema,
  /** The source's own description of the matched food — the audit trail for a bad match. */
  fdcDescription: z.string().nullable(),

  per100g: NutrientsSchema,
  /** per100g scaled by grams/100. Stored, not derived at render time. */
  computed: NutrientsSchema,

  /** Garnishes, "to taste" salt, optional extras — counted, but flagged. */
  optional: z.boolean().default(false),

  /**
   * Pantry ids this ingredient can be swapped for in the UI, calories held
   * constant — the side-dish question ("ris eller pasta?") answered at view
   * time. The stored ingredient stays the recipe's truth; a swap is display.
   */
  alternatives: z.array(SlugSchema).default([]),

  /**
   * The part of the dish this row belongs to ("Gryta", "Rostade rotsaker"), shown
   * as a heading over its rows. Display only; absent on a recipe in one part.
   */
  section: z.string().min(1).optional(),

  /**
   * Köttfärs (a 'Blandning' entry): the share of nötfärs, 0–100, the rest fläskfärs.
   * per100g is the blend at that share (src/blend.ts); the recipe page has a slider.
   */
  beefPercent: z.number().int().min(0).max(100).optional(),
})
export type Ingredient = z.infer<typeof IngredientSchema>

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------

export const ImageSchema = z.object({
  /** Filename within data/images/. Never a remote URL — the app must work offline. */
  file: z.string().min(1),
  /** 'willys' only in files from before 2026-12-29: goods are drawn now (src/pictures.ts), and it is not shown. */
  source: z.enum(['pexels', 'wikimedia', 'user', 'willys']),
  alt: z.string().default(''),
  /** Credit fields, populated for Pexels images. */
  photographer: z.string().nullable().default(null),
  photographerUrl: z.string().url().nullable().default(null),
  sourceUrl: z.string().url().nullable().default(null),
  /** Wikimedia Commons: "CC BY-SA 4.0", to be named with the photographer. */
  license: z.string().optional(),
})
export type RecipeImage = z.infer<typeof ImageSchema>

// ---------------------------------------------------------------------------
// Recipe
// ---------------------------------------------------------------------------

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD')

/** The clip of a small step: a scene drawn in code (mobile/clips/recept.mjs) and the food it is about. */
export const ClipSpecSchema = z.object({
  scene: z.string().min(1),
  /** A look in mobile/clips/utseende.mjs, or "till-servering": whatever the dish is eaten with. */
  what: z.string().min(1).optional(),
  /** The sauce's colour when the scene is over. */
  colour: z.string().regex(/^#[0-9a-f]{6}$/).optional(),
})
export type ClipSpec = z.infer<typeof ClipSpecSchema>

/** What a dish can be eaten with, by shelf (SERVING_KINDS in src/pickerOptions.ts). */
export const ServingKindSchema = z.enum(['ris', 'pasta', 'nudlar', 'potatis', 'matbrod'])
export type ServingKind = z.infer<typeof ServingKindSchema>

/** What src/stepPlan.ts needs to know of a step to set the cooking of pasta, ris… in among them. */
const PlanHints = {
  /** Only with these under Till servering, or not with these. */
  for: z.array(ServingKindSchema).min(1).optional(),
  not: z.array(ServingKindSchema).min(1).optional(),
  /** Minutes it takes, when its text names no time or names another. Never shown. */
  min: z.number().min(0).optional(),
  /** The pan cannot be left between this and the next step. */
  hot: z.boolean().optional(),
  /** It looks after itself, so something else can be started during it. */
  wait: z.boolean().optional(),
  /** It cooks what the dish is eaten with, the recipe's own way (rostade klyftor): nothing is added. */
  cooks: z.boolean().optional(),
  /** Only when the meat is on the bone, or only when it is not (src/meat.ts). */
  when: z.enum(['ben', 'benfritt']).optional(),
  /** Passed over in Laga-läget, because the user said so (src/stepEdit.ts); it stays in the text one reads. */
  hidden: z.literal(true).optional(),
  /** Lays the dish up, in the user's own way: `serve` adds nothing. */
  serves: z.literal(true).optional(),
}
export const StepSchema = z.union([
  z.string().min(1),
  z.object({
    text: z.string().min(1),
    ...PlanHints,
    /**
     * What Laga-läget shows to it, one after another (2026-12-29, the user). Absent: nothing decided, so what
     * src/clipSuggest.ts reads out of the text is shown for a fetched recipe. Empty: no clip here.
     */
    clips: z.array(ClipSpecSchema).max(8).optional(),
  }),
])
export type Step = z.infer<typeof StepSchema>
export const MomentSchema = z.object({
  text: z.string().min(1),
  clip: ClipSpecSchema.optional(),
  /** Several, one after another, instead of `clip`. */
  clips: z.array(ClipSpecSchema).max(8).optional(),
  ...PlanHints,
  /**
   * Which of the recipe's `steps` it is a part of, by number from 0: when it is changed, that text follows
   * (2026-12-30, the user: what one reads and what is played must not tell different things). Several when the text
   * is written twice, with and without bone. Absent: in none.
   */
  of: z.array(z.number().int().min(0)).min(1).optional(),
})
export type Moment = z.infer<typeof MomentSchema>

/** Has clips for Laga-läget that somebody has chosen or approved: read off the recipe itself, never kept in a list. */
export const hasClips = (recipe: { moments?: readonly Moment[]; steps?: readonly Step[] }): boolean =>
  (recipe.moments?.some((m) => m.clip || m.clips?.length) ?? false) || (recipe.steps?.some((s) => typeof s !== 'string' && (s.clips?.length ?? 0) > 0) ?? false)

/** What a baked thing or a dessert is counted in. */
export const MAKES_UNITS = ['st', 'bitar', 'portioner'] as const
export type MakesUnit = (typeof MAKES_UNITS)[number]

export const RecipeSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: SlugSchema,
  title: z.string().min(1),
  description: z.string().default(''),
  /** What it is written in, which its steps are read and put together by (src/stepPlan.ts); absent is Swedish. */
  language: z.enum(LANGUAGES).optional(),

  servings: z.number().int().positive(),
  /** Set on baking and desserts only (src/baking.ts): `servings` is then how many of these it makes. */
  makes: z.enum(MAKES_UNITS).optional(),
  /** Left for the user to choose, by the AI that made the recipe (src/choices.ts): the first option is the original's, `now` the one in the recipe. */
  choices: z
    .array(z.object({
      part: z.string(),
      now: z.number().int().min(0),
      /** `word`: how the steps say it, "champagnen". `pantryId` null: not among the varor, so it is not counted. */
      options: z.array(z.object({ pantryId: z.string().nullable(), name: z.string().min(1), quantity: z.number().positive(), unit: z.string().min(1), word: z.string().min(1) })).min(2),
    }))
    .min(1)
    .optional(),
  /** How many a batch is for the user, who may want fewer than the original makes; absent is `servings`. The amounts are the original's. */
  batch: z.number().int().min(1).max(100).optional(),
  prepMinutes: z.number().int().min(0).default(0),
  cookMinutes: z.number().int().min(0).default(0),

  tags: z.array(z.string().min(1)).default([]),
  cuisine: z.string().nullable().default(null),

  image: ImageSchema.nullable().default(null),

  /**
   * Where a recipe imported from elsewhere came from: the original (ICA, Arla…)
   * with its own rating, and the service it was fetched through. Shown on the
   * recipe page — ReceptAPI's free tier requires the attribution. Null for
   * recipes Claude wrote.
   */
  origin: z
    .object({
      name: z.string().min(1),
      url: z.string().url(),
      /** The original page's own rating, when it has one: average and number of votes. */
      rating: z.object({ value: z.number(), count: z.number().int() }).nullable().default(null),
      via: z.string().nullable().default(null),
      viaUrl: z.string().url().nullable().default(null),
    })
    .nullable()
    .default(null),

  // On the array, not the recipe: a refine on RecipeSchema would hide its .shape.
  ingredients: z
    .array(IngredientSchema)
    .min(1)
    // Rows without a part come first (the dish itself), then the parts, each row in one —
    // so a one-pot dish is its rows plus "Till servering".
    .refine((rows) => rows.every((r, i) => r.section || !rows[i - 1]?.section), {
      message: 'rader utan rubrik (section) måste stå före rubrikerna',
    }),
  /**
   * The dish's own steps. Cooking what it is eaten with is not written here when the steps say {bas}
   * or `serve` is set: src/stepPlan.ts adds it for whatever is chosen. Show them only through that file.
   */
  steps: z.array(StepSchema).min(1),
  /**
   * The same dish made in the air fryer instead of the oven, as a whole step list of its own
   * (2026-12-10, the user: two tabs, Ugn | Airfryer, the right instructions at once instead of
   * an extra last step). Absent when the dish is not made in the air fryer; `steps` is the oven's.
   */
  airfryerSteps: z.array(StepSchema).min(1).optional(),
  /**
   * `steps` taken one small thing at a time, for Laga-läget on the phone (2026-12-28, the user:
   * "Hacka lök, morot och selleri" is three, each with its own short clip going round until
   * the next is pressed). Everywhere else `steps` is shown. Absent: Laga-läget shows `steps`. Changed by the
   * user in the step editor (src/stepEdit.ts), which keeps the two together.
   */
  moments: z.array(MomentSchema).min(1).optional(),
  /** How the small steps end: laid up on or with whatever is chosen under Till servering. */
  serve: z
    .object({
      /** "såsen", "stroganoffen". */
      dish: z.string().min(1),
      /** Strewn over last, and its look in the clip. */
      topp: z.object({ text: z.string().min(1), look: z.string().min(1).optional() }).optional(),
      /** With pasta, how it is turned down into the pan instead of the dish being poured over it. */
      mix: z.string().min(1).optional(),
    })
    .optional(),
  /**
   * The meat can be another kind: anything as quickly done (curry, wok), or anything for slow cooking (kalops).
   * The steps must then speak of it with the words in src/meat.ts. Absent: only what its own shelf has.
   */
  swapMeat: z.enum(['snabbt', 'langkok']).optional(),
  /**
   * The steps follow what the dish is eaten with though none of them names it any more: the user took that one away
   * (src/stepEdit.ts), and the rice is still to be cooked.
   */
  follows: z.literal(true).optional(),
  notes: z.string().default(''),

  /**
   * Tillbehör the recipe page offers as quick picks (korv med bröd: senap, ketchup,
   * räksallad…): a saved ingredient and its amount per portion. Choosing one adds it as a
   * row under "Tillbehör", saved like any other row; this is only the menu, and the
   * rows stay the recipe's truth.
   */
  toppings: z
    .array(z.object({ pantryId: SlugSchema, quantity: z.number().positive(), unit: z.string().min(1) }))
    .default([]),

  /**
   * The marinade the rows under "Marinad" are (src/marinade.ts): a copy of the marinade's
   * name and steps at the time it was chosen, and the weight of meat it is made for, which
   * its amounts were scaled to. The rows themselves stay the recipe's truth, so a later
   * change to the marinade file moves no recipe. Null on a recipe whose marinade is part of
   * the dish (butter chicken) or that has none.
   */
  marinade: z
    .object({
      id: SlugSchema,
      name: z.string().min(1),
      /** Meat as bought, bone included: the marinade's own `forGrams` is scaled to this. */
      forGrams: z.number().positive(),
      steps: z.array(z.string().min(1)).min(1),
    })
    .nullable()
    .default(null),

  /**
   * The sauce served with it, swappable the same way, rows under "Sås": a copy of its name
   * and steps and the portions its amounts were scaled to. `id` null is "Ingen sås": no
   * rows, no steps, the slot kept so one can be chosen again. Null on a recipe whose sauce
   * is part of the dish (svampsås, a stew) or that has none to swap.
   */
  sauce: z
    .object({
      id: SlugSchema.nullable(),
      name: z.string().min(1),
      forPortions: z.number().positive(),
      steps: z.array(z.string().min(1)),
    })
    .nullable()
    .default(null),

  nutrition: z.object({
    total: NutrientsSchema,
    perServing: NutrientsSchema,
  }),

  meta: z.object({
    createdAt: IsoDateSchema,
    updatedAt: IsoDateSchema,
    /** Set once you've eyeballed the numbers and believe them. */
    verified: z.boolean().default(false),
    /** 1–5 stars for the dish itself; null means not rated yet. */
    rating: z.number().int().min(1).max(5).nullable().default(null),
    /** Provenance, e.g. "claude+usda" or "sample-placeholder". */
    source: z.string().default('claude+usda'),
    /**
     * Put away by the user (tired of it, did not like it): kept, but out of the
     * recipe list, the Veckan picker and Frukost; shown under Arkivet and can be
     * taken back.
     */
    archived: z.boolean().default(false),
    archivedAt: IsoDateSchema.nullable().default(null),
  }),
})
export type Recipe = z.infer<typeof RecipeSchema>

// ---------------------------------------------------------------------------
// Weight log and profile
// ---------------------------------------------------------------------------

/**
 * The personal inputs behind the calorie target. Stored at the user's explicit
 * choice (2026-08-28): the repo is local-only, and recomputing the target from
 * the latest weight needs the full Mifflin-St Jeor inputs, not just the result.
 */
export const ProfileSchema = z.object({
  schemaVersion: z.literal(1),
  sex: z.enum(['man', 'kvinna']),
  heightCm: z.number().positive(),
  birthYear: z.number().int().min(1900),
  /** 1.2 = sedentary. The multiplier, not a label, so the maths is auditable. */
  activityFactor: z.number().min(1).max(2.5),
  /** Daily deficit against maintenance; 500 targets ~0.5 kg/week. */
  deficitKcal: z.number().min(0),
})
export type Profile = z.infer<typeof ProfileSchema>

export const WeightEntrySchema = z.object({
  date: IsoDateSchema,
  kg: z.number().min(20).max(400),
})
export type WeightEntry = z.infer<typeof WeightEntrySchema>

export const WeightLogSchema = z.object({
  schemaVersion: z.literal(1),
  /** One entry per date; kept sorted ascending by the server. */
  entries: z.array(WeightEntrySchema),
})
export type WeightLog = z.infer<typeof WeightLogSchema>

// ---------------------------------------------------------------------------
// The Veckan plan: dinners, and lunches now and then
// ---------------------------------------------------------------------------

/**
 * The two meals a day can hold (2026-12-05, the user: lunch now and then, a tab of its
 * own, otherwise the same). Dinner is the field absent, so every older entry is one.
 */
export type Meal = 'middag' | 'lunch'
export const MEALS: readonly Meal[] = ['middag', 'lunch']

/**
 * One planned dinner or lunch. The title is stored alongside the id so the history stays
 * readable after a recipe is renamed or deleted. An entry is identified by (date, meal).
 */
export const PlanEntrySchema = z.object({
  date: IsoDateSchema,
  /** 'lunch' for a lunch; absent is dinner. */
  meal: z.literal('lunch').optional(),
  recipeId: SlugSchema,
  title: z.string().min(1),
  /** Portions eaten that day, for the shopping list; absent is one. Choosing another dish resets it. */
  portions: z.number().int().min(1).max(20).optional(),
  /** The saved ingredient chosen under "Till servering" (ris, pasta, potatis…); absent is as written. */
  side: SlugSchema.optional(),
  /**
   * false when the day is left out of the shopping list ("Handla" unticked, or shopped for
   * with "Klar med handlingen"); absent is ticked. Shared by the program and the phone.
   */
  shop: z.literal(false).optional(),
})
export type PlanEntry = z.infer<typeof PlanEntrySchema>

export const mealOf = (entry: Pick<PlanEntry, 'meal'>): Meal => entry.meal ?? 'middag'
/** An entry's identity, for maps and queues: the date, plus ":lunch" for a lunch. */
export const planKey = (date: string, meal: Meal): string => (meal === 'lunch' ? `${date}:lunch` : date)
export const entryKey = (entry: Pick<PlanEntry, 'date' | 'meal'>): string => planKey(entry.date, mealOf(entry))
/** The entry with its meal set; dinner leaves the field out. */
export const withMeal = ({ meal: _, ...entry }: PlanEntry, meal: Meal): PlanEntry =>
  meal === 'lunch' ? { ...entry, meal } : entry
/** Ascending by date, lunch before dinner on the same day. */
export const comparePlanEntries = (a: PlanEntry, b: PlanEntry): number =>
  a.date.localeCompare(b.date) || (a.meal ? 0 : 1) - (b.meal ? 0 : 1)

export const PlanSchema = z
  .object({
    schemaVersion: z.literal(1),
    /** At most one dinner and one lunch per date; kept sorted by the server. Past days are kept as history. */
    entries: z.array(PlanEntrySchema),
  })
  .refine((plan) => new Set(plan.entries.map(entryKey)).size === plan.entries.length, {
    message: 'Två rätter på samma dag och måltid.',
  })
export type Plan = z.infer<typeof PlanSchema>

/**
 * The shop order on the phone (data/gangar.json for Willys, data/gangar-citygross.json for
 * Citygross, 2026-11-28): the aisles of the user's store in the order walked, a default aisle per ingredient category, and the
 * ingredients the category does not place (smör is "fett och olja" but in the
 * dairy aisle). Anything unplaced goes to Resten (not the last aisle: Glassdisken is last).
 */
export const AislesSchema = z.object({
  schemaVersion: z.literal(1),
  store: z.string(),
  aisles: z.array(z.object({ id: SlugSchema, name: z.string().min(1) })).min(1),
  byCategory: z.record(z.string(), SlugSchema),
  byIngredient: z.record(SlugSchema, SlugSchema),
  /** A shelf product put on the list as is: its shelf's aisle, where its category would mislead. */
  byShelf: z.record(SlugSchema, SlugSchema).default({}),
  /** A vara for the house, by its name in small letters: its own aisle (data/varor.json) is the user's Willys'. */
  byName: z.record(z.string(), SlugSchema).default({}),
})
export type Aisles = z.infer<typeof AislesSchema>

/**
 * Varor without a brand that matters (data/varor.json, the user, 2026-10-30):
 * tandkräm, toapapper. A name, its kind and the aisle.
 */
export const GoodsSchema = z.object({
  schemaVersion: z.literal(1),
  goods: z.array(
    z.object({
      id: SlugSchema,
      name: z.string().min(1),
      /** Its picture: `foto-<kategori>-<bild>`, a file in data/images/varor/ (src/pictures.ts). */
      kind: SlugSchema.optional(),
      /** Other words it is found by. */
      query: z.string().optional(),
      aisle: SlugSchema,
      /** Varor's heading when it is not Hem och hygien: "Bakning" (see CatalogShelf.department). */
      department: z.string().min(1).optional(),
      /** The category it lies in, when that is not Hem och hygien: te, bakplåtspapper under Till bakning. */
      shelf: SlugSchema.optional(),
    }),
  ),
})
export type Goods = z.infer<typeof GoodsSchema>

/**
 * Extra varor on the shopping list (data/inkopslista.json, 2026-10-30): things no
 * recipe asks for, added from the program (Varor) or the phone,
 * synced both ways like the plan. One of four kinds by what is set: a saved
 * ingredient (`pantryId`), a shelf product (`shelf`), a vara
 * without a brand (`aisle`), or free text (none).
 */
export const ShoppingExtraSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  name: z.string().min(1).max(120),
  amount: z.string().max(40).optional(),
  pantryId: SlugSchema.optional(),
  shelf: SlugSchema.optional(),
  category: z.string().max(40).optional(),
  aisle: SlugSchema.optional(),
  /** Its picture: `foto-<kategori>-<bild>`, a file in data/images/varor/ (src/pictures.ts). */
  kind: SlugSchema.optional(),
  /** A shelf product's Willys code, so the phone can tell which stores sell it. */
  code: z.string().regex(/^\d{1,12}(_[A-Z]{2})?$/).optional(),
})
export type ShoppingExtra = z.infer<typeof ShoppingExtraSchema>

export const ShoppingExtrasSchema = z.object({
  schemaVersion: z.literal(1),
  items: z.array(ShoppingExtraSchema),
})

/** Önskade varor (data/onskade-varor.json, src/wanted.ts): the extra varor typed in by hand, kept. */
export const WantedSchema = z.object({
  schemaVersion: z.literal(1),
  /** One per extra added, by the extra's id, so adding it again counts again. */
  added: z.array(z.object({ id: z.string(), name: z.string().min(1), date: z.string() })),
  /** Dealt with: fetched, already there, or not wanted. */
  done: z.array(z.object({ name: z.string().min(1), date: z.string(), note: z.string() })),
})
export type Wanted = z.infer<typeof WantedSchema>

/**
 * What the user's own Willys does not sell (data/butik.json, scripts/butik.ts,
 * 2026-10-30): the shelf products and saved ingredients its web assortment lacks.
 * The pickers hide them unless asked. The store's web assortment, so
 * close to its shelves but not a promise.
 */
export const StoreAssortmentSchema = z.object({
  schemaVersion: z.literal(1),
  storeId: z.string().min(1),
  storeName: z.string().min(1),
  checkedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** How many products were checked, carried or not. */
  checked: z.number().int().nonnegative(),
  notCarried: z.array(
    z.object({
      /** Willys code with suffix, as on the shelf. */
      code: z.string(),
      name: z.string(),
      /** The shelves it is on; empty for a saved ingredient on none. */
      shelves: z.array(SlugSchema),
    }),
  ),
})
export type StoreAssortment = z.infer<typeof StoreAssortmentSchema>

// ---------------------------------------------------------------------------
// Katalog — a curated slice of the Willys assortment
// ---------------------------------------------------------------------------

/**
 * One product on a shelf. Unlike a saved ingredient this is a candidate, not a
 * decision: everything on the yoghurt shelf could stand in for the yoghurt in
 * a recipe, and choosing one promotes it to data/ingredients/.
 *
 * `labels` are ours, set by judgement when the shelf is curated — Willys'
 * categories are too coarse to rely on (laktosfri turkisk yoghurt is filed under
 * "Matlagning"). Keys are free-form per shelf, e.g. { typ: "grekisk", smak:
 * "naturell", fett: 10, laktosfri: true }.
 */
export const CatalogProductSchema = z.object({
  /** Willys code with suffix, e.g. "101122811_ST". */
  code: z.string().min(1),
  /** Its picture, when it is not the shelf's. */
  kind: SlugSchema.optional(),
  /** What sort it is, "Bacon, tärnat": never a brand (2026-12-29, the user). */
  name: z.string().optional(),
  /** Other words for it, to search by: "prästost" and "gouda" find Hårdost. */
  aliases: z.array(z.string().min(1)).optional(),
  /** The product the figures are read off, in the shop's words: "Garant Bacon Rökt & Skivat 140g". */
  label: z.string().optional(),
  size: z.string().optional(),
  /** The packs it is usually sold in, whoever makes it: "2dl", "5dl". For what Handla says to buy. */
  sizes: z.array(z.string().min(1)).optional(),
  /** Null when the product carries no nutrition declaration. */
  per100g: NutrientsSchema.nullable().optional(),
  /** The label's per-portion basis in grams, when it has one (Wasa: one slice). */
  portionGrams: z.number().positive().nullable().optional(),
  /**
   * Grams per piece set by Claude when the pack does not say; for meat on the bone, the
   * whole piece as bought (a klubba ~110 g). Wins over the pack.
   */
  pieceGrams: z.number().positive().optional(),
  pieceGramsNote: z.string().optional(),
  /**
   * Meat on the bone (2026-11-14, the user): the share of the weight that is eaten, meat and
   * skin (klubba 0,75). The label is per 100 g eaten; the saved ingredient is counted by the
   * weight as bought, so its kcal per 100 g are the label's times this.
   */
  edibleShare: z.number().min(0.1).max(1).optional(),
  edibleShareNote: z.string().optional(),
  /** The word a recipe title uses for it ("kycklingklubbor"), carried to the saved ingredient. */
  titleName: z.string().min(1).optional(),
  /** Pasta, ris and bread to bake: minutes in the pot or oven as the packet says, from–to. Absent when it does not. */
  cookMinutes: z.tuple([z.number().positive(), z.number().positive()]).optional(),
  fetchedAt: IsoDateSchema.optional(),
  /**
   * The user's store, when it does not sell this product (data/butik.json). Set by the
   * server on the shelves it hands out, never written to a shelf file.
   */
  elsewhere: z.string().optional(),
})
export type CatalogProduct = z.infer<typeof CatalogProductSchema>

export const CatalogShelfSchema = z.object({
  schemaVersion: z.literal(1),
  id: SlugSchema,
  name: z.string().min(1),
  /** The picture of the category (src/pictures.ts). */
  kind: SlugSchema.optional(),
  /**
   * What belongs on this shelf and what does not, in words — so the next
   * refresh applies the same judgement and the user can read and correct it.
   */
  definition: z.object({
    include: z.array(z.string().min(1)).min(1),
    exclude: z.array(z.string().min(1)),
  }),
  /** The Willys searches the shelf was collected from. */
  queries: z.array(z.string().min(1)).default([]),
  /**
   * Candidates that are not ingredients yet. Empty in the user's bank, where every vara is an ingredient of its own
   * (`shelf` on it); `scripts/katalog.ts bygg` fetches what is written here and makes ingredients of it.
   */
  products: z.array(CatalogProductSchema).default([]),
  /** Hits reviewed and turned away, with the reason — so they are not re-reviewed. */
  rejected: z.array(z.object({ code: z.string(), name: z.string(), reason: z.string() })).default([]),
  /** Borderline hits left for the user to decide. */
  undecided: z.array(z.object({ code: z.string(), name: z.string(), question: z.string() })).default([]),
  /**
   * How a product from this shelf becomes a saved ingredient when it is picked:
   * its units (most natural first) and category. Density comes from the table
   * in units.ts, piece weight from the pack size (src/katalog.ts). Without this
   * block the shelf can be browsed but nothing on it can be chosen.
   */
  ingredient: z
    .object({
      category: z.string().min(1),
      units: z.array(z.string().min(1)).min(1),
      defaultQuantity: z.number().positive(),
      /** g/ml for a product whose name the density table does not know (rågflingor). */
      density: z.number().positive().optional(),
      densityNote: z.string().optional(),
    })
    .optional(),
  /**
   * Saved ingredients this shelf can replace in a recipe ("Byt produkt"),
   * besides the ones that are themselves products on the shelf — e.g. the
   * Livsmedelsverket record for raw chicken thigh on the kyckling shelf.
   */
  appliesTo: z.array(SlugSchema).default([]),
  /**
   * Shelves with the same group are offered together, a tab each named `tab`:
   * a chicken row opens Filé and Med ben. Choosing from the other tab keeps the
   * grams of meat and counts them in the new product's own unit.
   */
  group: SlugSchema.optional(),
  tab: z.string().min(1).optional(),
  /**
   * The heading the shelf stands under in Varor (the user, 2026-12-17): "Bakning" holds
   * socker, mjöl, mandel, choklad…, "Pålägg" skinka and kalkon. Only for finding things:
   * Byt still offers one shelf's products, since flour does not stand in for sugar.
   */
  department: z.string().min(1).optional(),
  /**
   * Kept together only to be found ("Till bakning": marsipan, kakao, gelatin): its things do not stand in
   * for each other, so Byt never offers one for another and there is no "vilken som helst".
   */
  mixed: z.literal(true).optional(),
  /**
   * A part of another category, listed there and not by itself: kycklingben are found under Kyckling and potatoes under
   * Grönsaker, but Byt and Till servering still need them apart.
   */
  partOf: SlugSchema.optional(),
  /** The varor of the category the user's store does not sell (data/butik.json). Set by the server, never in the file. */
  lacks: z.object({ store: z.string(), ids: z.array(SlugSchema) }).optional(),
})
export type CatalogShelf = z.infer<typeof CatalogShelfSchema>

// ---------------------------------------------------------------------------
// Utbytbara delar: marinader (data/marinader/) och såser (data/saser/)
// ---------------------------------------------------------------------------

/**
 * A part of a dish a recipe can swap for another (src/parts.ts): a marinade (the user,
 * 2026-11-14: to vary it between dishes) or a sauce served with it. Written by Claude;
 * the app only reads them. Choosing one copies its rows, name and steps into the recipe.
 */
const PartFileSchema = z.object({
  schemaVersion: z.literal(1),
  id: SlugSchema,
  name: z.string().min(1),
  description: z.string().default(''),
  /** Taste, as filter chips: het, söt, rökig, syrlig, örtig, krämig. */
  tags: z.array(z.string().min(1)).default([]),
  /** What it suits, also chips: kyckling, fläsk, nöt, lamm, fisk. */
  suits: z.array(z.string().min(1)).default([]),
  ingredients: z
    .array(z.object({ pantryId: SlugSchema, quantity: z.number().positive(), unit: z.string().min(1) }))
    .min(1),
  /**
   * How it is made and used, for any dish: what is grated or chopped, how long, a glaze at
   * the end, "servera till". The recipe's own steps never mention it.
   */
  steps: z.array(z.string().min(1)).min(1),
  /** A recipe it was taken from, shown with it. */
  origin: z
    .object({
      name: z.string().min(1),
      url: z.string().url(),
      rating: z.object({ value: z.number(), count: z.number().int() }).nullable().default(null),
    })
    .nullable()
    .default(null),
  /** English, for Pexels: what it looks like served (meat in the marinade, cooked; the sauce). */
  photoQuery: z.string().default(''),
  image: ImageSchema.nullable().default(null),
})

/** Amounts for `forGrams` of meat as bought, bone included, scaled to the recipe's. */
export const MarinadeSchema = PartFileSchema.extend({ forGrams: z.number().positive() })
export type Marinade = z.infer<typeof MarinadeSchema>

/** Amounts for `forPortions` portions, scaled to the recipe's. */
export const SauceSchema = PartFileSchema.extend({ forPortions: z.number().positive() })
export type Sauce = z.infer<typeof SauceSchema>

// ---------------------------------------------------------------------------
// Receptkö — recipes found in the "Hitta recept" tab, waiting for Claude
// ---------------------------------------------------------------------------

/**
 * A recipe the user picked in "Hitta recept". Importing needs judgement (which
 * saved ingredient, which calorie band), so the app only queues it; Claude
 * imports with `scripts/receptapi.ts importera <slug>` and removes the line.
 */
export const RecipeQueueItemSchema = z.object({
  /** ReceptAPI slug. */
  slug: z.string().min(1),
  title: z.string().min(1),
  /** Where ReceptAPI got it (ICA, Arla, Köket…), when known. */
  source: z.string().nullable().default(null),
  addedAt: IsoDateSchema,
  /** Anything the user wants said, e.g. "utan svamp". */
  note: z.string().default(''),
})
export type RecipeQueueItem = z.infer<typeof RecipeQueueItemSchema>

export const RecipeQueueSchema = z.object({
  schemaVersion: z.literal(1),
  items: z.array(RecipeQueueItemSchema),
})
export type RecipeQueue = z.infer<typeof RecipeQueueSchema>

// ---------------------------------------------------------------------------
// Frukost builders
// ---------------------------------------------------------------------------

/**
 * One choice in a breakfast builder: a saved ingredient and how much of it goes
 * on one sandwich or into one jar. The amount is a judgement ("two thin slices
 * of cheese is ~15 g"), recorded here once; the nutrition comes live from the
 * saved ingredient. `npm run validate` checks every id exists and every unit
 * resolves.
 */
export const BreakfastItemSchema = z.object({
  pantryId: SlugSchema,
  quantity: z.number().positive(),
  unit: z.string().min(1),
  /** Shown in the UI, e.g. "två tunna hyvelskivor". */
  note: z.string().default(''),
})
export type BreakfastItem = z.infer<typeof BreakfastItemSchema>

/**
 * A katalog shelf offered in a builder slot, and the amount a product picked
 * from it gets — the same judgement as a BreakfastItem, made once per shelf.
 * Picking one saves it as an ingredient and appends it to the slot's list.
 */
export const ShelfLinkSchema = z.object({
  shelf: SlugSchema,
  quantity: z.number().positive(),
  unit: z.string().min(1),
  note: z.string().default(''),
})
export type ShelfLink = z.infer<typeof ShelfLinkSchema>

/**
 * A preset ("Äppelpaj", "Choklad & banan"): one press sets the liquid, the
 * flavours stirred in and the toppings, all by saved-ingredient id. Afterwards
 * everything can be changed by hand; a preset is a starting point.
 */
export const BreakfastPresetSchema = z.object({
  name: z.string().min(1),
  /** Leave the current liquid alone when omitted. */
  liquid: SlugSchema.optional(),
  mixins: z.array(SlugSchema).default([]),
  toppings: z.array(SlugSchema).default([]),
})
export type BreakfastPreset = z.infer<typeof BreakfastPresetSchema>

/**
 * A jar made the evening before and eaten cold: overnight oats, chiapudding.
 * Two kinds of flavour, as the user put it: what is stirred in and left to
 * stand overnight (`mixins`), and what goes on top in the morning (`toppings`).
 */
export const BreakfastJarSchema = z.object({
  /** Always in the jar (havregryn, chiafrön); empty for a bowl or a smoothie. */
  base: z.array(BreakfastItemSchema).default([]),
  /** Exactly one is chosen; the first is the default. */
  liquids: z.array(BreakfastItemSchema).min(1),
  /** Stirred in the evening before. Any number. */
  mixins: z.array(BreakfastItemSchema).default([]),
  /** On top in the morning. Any number. */
  toppings: z.array(BreakfastItemSchema),
  presets: z.array(BreakfastPresetSchema).default([]),
  shelves: z
    .object({
      liquids: z.array(ShelfLinkSchema).default([]),
      mixins: z.array(ShelfLinkSchema).default([]),
      toppings: z.array(ShelfLinkSchema).default([]),
    })
    .default({}),
})
export type BreakfastJar = z.infer<typeof BreakfastJarSchema>

/**
 * A porridge grain with the water it is cooked in, per the amount given — from
 * the package's own instructions (Axa: 1 dl havregryn, 2,5 dl vatten). Null
 * water means the package gives no amount; the tab says "följ paketet".
 */
export const PorridgeGrainSchema = BreakfastItemSchema.extend({
  water: z.object({ quantity: z.number().positive(), unit: z.string().min(1) }).nullable().default(null),
  /** How long and how, and where the amount came from. */
  cookNote: z.string().default(''),
})
export type PorridgeGrain = z.infer<typeof PorridgeGrainSchema>

/** Gröt: choose the grain; water and salt follow it; toppings and presets as for a jar. */
export const PorridgeSchema = z.object({
  grains: z.array(PorridgeGrainSchema).min(1),
  /** Saved-ingredient id of the water (0 kcal, but it belongs in the list). */
  water: SlugSchema,
  /** Salt per one unit of grain (½ krm per dl). */
  salt: BreakfastItemSchema,
  toppings: z.array(BreakfastItemSchema),
  presets: z.array(BreakfastPresetSchema).default([]),
  /** Frukost recipes this builder replaces in the tab (the old havregrynsgröt recipe). */
  hidesRecipes: z.array(SlugSchema).default([]),
})
export type Porridge = z.infer<typeof PorridgeSchema>

/**
 * Ägg: boiled or fried (äggröra and omelett are the same thing, cooked
 * differently). `egg` is one egg; the count is chosen in the tab. Fat is per
 * pan, milk per egg, fillings per portion.
 */
export const EggBreakfastSchema = z.object({
  egg: BreakfastItemSchema,
  boiled: z.object({ toppings: z.array(BreakfastItemSchema) }),
  fried: z.object({
    fat: BreakfastItemSchema,
    milk: BreakfastItemSchema,
    fillings: z.array(BreakfastItemSchema),
  }),
})
export type EggBreakfast = z.infer<typeof EggBreakfastSchema>

export const BreakfastConfigSchema = z.object({
  schemaVersion: z.literal(1),
  smorgas: z.object({
    /** Always on the sandwich. */
    spread: BreakfastItemSchema,
    breads: z.array(BreakfastItemSchema).min(1),
    /** Any number per sandwich (ost + gurka, kaviar + ägg); none means just butter. */
    toppings: z.array(BreakfastItemSchema).min(1),
    shelves: z
      .object({
        breads: z.array(ShelfLinkSchema).default([]),
        toppings: z.array(ShelfLinkSchema).default([]),
      })
      .default({}),
  }),
  grot: PorridgeSchema,
  overnightOats: BreakfastJarSchema,
  chiapudding: BreakfastJarSchema,
  /** Fil eller yoghurt i skål med topping — a jar without the night. */
  filYoghurt: BreakfastJarSchema,
  /** Everything in the blender: liquid and `mixins`; no toppings. */
  smoothie: BreakfastJarSchema,
  agg: EggBreakfastSchema,
})
export type BreakfastConfig = z.infer<typeof BreakfastConfigSchema>

/**
 * Mifflin-St Jeor, the same equation the 1700 figure came from. Age is by
 * calendar year - close enough for a number that is an estimate to begin with.
 */
export function maintenanceKcal(profile: Profile, kg: number, onDate: string): number {
  const age = Number(onDate.slice(0, 4)) - profile.birthYear
  const bmr = 10 * kg + 6.25 * profile.heightCm - 5 * age + (profile.sex === 'man' ? 5 : -161)
  return bmr * profile.activityFactor
}

/** The number the front page shows: maintenance at this weight, minus the deficit. */
export function dailyTargetKcal(profile: Profile, kg: number, onDate: string): number {
  const need = Math.round(maintenanceKcal(profile, kg, onDate))
  // Never a plan to lose weight for someone who is underweight, nor to live on too little.
  if (kg / (profile.heightCm / 100) ** 2 < 18.5) return need
  return Math.max(Math.round(need - profile.deficitKcal), Math.min(need, profile.sex === 'man' ? 1500 : 1200))
}

// ---------------------------------------------------------------------------
// Nutrition maths
// ---------------------------------------------------------------------------

/**
 * Apply `fn` to every nutrient, rounding the result. Nulls pass straight through —
 * an unknown fibre value must not silently become 0 g of fibre.
 */
function mapNutrients(n: Nutrients, fn: (value: number) => number): Nutrients {
  const opt = (value: number | null) => (value === null ? null : round1(fn(value)))
  return {
    kcal: round1(fn(n.kcal)),
    protein: round1(fn(n.protein)),
    carbs: round1(fn(n.carbs)),
    fat: round1(fn(n.fat)),
    fiber: opt(n.fiber),
    sugar: opt(n.sugar),
    satFat: opt(n.satFat),
    sodium: opt(n.sodium),
  }
}

/** Scale a per-100g nutrient profile to an actual gram weight. */
export const scaleToGrams = (per100g: Nutrients, grams: number): Nutrients =>
  mapNutrients(per100g, (value) => (value * grams) / 100)

/** Divide a nutrient profile by the serving count. */
export const perServing = (total: Nutrients, servings: number): Nutrients =>
  mapNutrients(total, (value) => value / servings)

/**
 * Sum one nutrient across ingredients, using their *stored* `computed` values
 * rather than re-deriving — so the total agrees with what a reader adding up the
 * column by hand would get.
 *
 * Returns null if any ingredient's value is unknown. Reporting "9.4 g fibre" when
 * one ingredient's fibre was never measured is an understatement dressed up as a
 * measurement, and this app's whole point is that its numbers can be trusted.
 */
function sumKey(ingredients: readonly Ingredient[], key: NutrientKey): number | null {
  let total = 0
  for (const ing of ingredients) {
    const value = ing.computed[key]
    if (value === null) return null
    total += value
  }
  return round1(total)
}

export function sumIngredients(ingredients: readonly Ingredient[]): Nutrients {
  // Macros are non-nullable in the schema, so these sums can never come back null.
  const required = (key: NutrientKey) => sumKey(ingredients, key) ?? 0
  return {
    kcal: required('kcal'),
    protein: required('protein'),
    carbs: required('carbs'),
    fat: required('fat'),
    fiber: sumKey(ingredients, 'fiber'),
    sugar: sumKey(ingredients, 'sugar'),
    satFat: sumKey(ingredients, 'satFat'),
    sodium: sumKey(ingredients, 'sodium'),
  }
}

/** Recompute a recipe's nutrition block from its ingredient list. */
export function deriveNutrition(
  ingredients: readonly Ingredient[],
  servings: number,
): Recipe['nutrition'] {
  const total = sumIngredients(ingredients)
  return { total, perServing: perServing(total, servings) }
}

/** Tolerance for comparing stored totals against derived ones (accumulated rounding). */
export const NUTRITION_TOLERANCE = 0.5

/**
 * Returns the nutrient keys where a recipe's stored totals disagree with what its
 * own ingredients add up to. Empty array means the file is internally consistent.
 */
export function findNutritionDrift(recipe: Recipe): string[] {
  const derived = deriveNutrition(recipe.ingredients, recipe.servings)
  const drift: string[] = []
  for (const block of ['total', 'perServing'] as const) {
    for (const key of NUTRIENT_KEYS) {
      const stored = recipe.nutrition[block][key]
      const expected = derived[block][key]
      if (stored === null && expected === null) continue
      if (stored === null || expected === null) {
        drift.push(`${block}.${key} (stored ${stored}, expected ${expected})`)
        continue
      }
      if (Math.abs(stored - expected) > NUTRITION_TOLERANCE) {
        drift.push(`${block}.${key} (stored ${stored}, expected ${expected})`)
      }
    }
  }
  return drift
}

export const totalMinutes = (r: Recipe): number => r.prepMinutes + r.cookMinutes

// ---------------------------------------------------------------------------
// Pantry — the ingredient library
// ---------------------------------------------------------------------------

/**
 * A USDA portion, stored verbatim so `resolveGrams` can consume it offline.
 *
 * This is the half people forget to cache. Nutrition alone does not let you turn
 * "1 stor lök" into 150 g — the portion table does, and without it the pantry
 * would still need the API for anything not weighed in grams.
 */
export const PortionSchema = z.object({
  gramWeight: z.number().positive(),
  amount: z.number().positive(),
  modifier: z.string().nullable(),
  measureUnitName: z.string().nullable(),
  portionDescription: z.string().nullable(),
})
export type Portion = z.infer<typeof PortionSchema>

/** Loose grouping for the ingredient view. Swedish, and not enforced. */
export const INGREDIENT_CATEGORIES = [
  'grönsaker',
  'frukt',
  'kött',
  'fisk',
  'mejeri',
  'ägg',
  'spannmål',
  'baljväxter',
  'nötter och frön',
  'fett och olja',
  'kryddor',
  'skafferi',
] as const

/**
 * One resolved ingredient, kept so the decision never has to be made twice.
 *
 * The expensive part of adding a recipe is not the API call — it is choosing
 * between twenty-five USDA candidates and translating the name. That judgement is
 * recorded here once and reused forever.
 *
 * Deliberately *not* a live dependency of recipes. Recipe files keep their own
 * copy of these numbers, so refreshing an entry here can never silently change
 * the calories of a meal cooked last month.
 */
export const PantryIngredientSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  /** Swedish slug, ASCII, and the filename. */
  id: SlugSchema,
  /** Swedish display name, e.g. "Gul lök". */
  name: z.string().min(1),
  /** Other Swedish names worth finding it by, e.g. "lök" for "Gul lök". */
  aliases: z.array(z.string().min(1)).default([]),
  category: z.string().min(1),
  /**
   * A particular one of a sort, kept where its own figures or name matter: the bread and
   * yoghurt Frukost counts with. To choose from there is only the sort (Påsbröd, Yoghurt), so it is not offered (2026-12-29).
   */
  unlisted: z.boolean().optional(),
  /** Fetched by the program for a recipe the AI made (server/ai/goods.ts), so the user may change it as if it were their own. */
  fetched: z.boolean().optional(),
  /** Its picture: `foto-<kategori>-<bild>`, a file in data/images/varor/ (src/pictures.ts). */
  kind: SlugSchema.optional(),

  fdcId: z.number().int().positive(),
  fdcDataType: FdcDataTypeSchema,
  /** The source's own wording, kept verbatim — it is the source record. */
  fdcDescription: z.string(),

  per100g: NutrientsSchema,
  /** USDA portion table. Livsmedelsverket has none; see `pieceGrams` and `density`. */
  portions: z.array(PortionSchema).default([]),

  /**
   * The units that make sense for *this* food, most natural first.
   *
   * A judgement, not a derivation. USDA will happily tell you what a cup of
   * minced beef weighs, but nobody writes "2 dl köttfärs" — meat is grams, milk
   * is deciliter, spices are tesked, and onions come in whole ones. Offering
   * every unit USDA knows produces nonsense like "0,97 dl mjölk"; offering the
   * two or three a Swedish cook would actually write produces a recipe.
   *
   * Empty means the judgement has not been made yet — validate flags it.
   */
  units: z.array(z.string().min(1)).default([]),
  /** A sensible starting amount, in `units[0]`. 1 msk oil, 2 dl milk, 150 g meat. */
  defaultQuantity: z.number().positive().default(100),

  /**
   * What one of these weighs, when USDA's own sizes do not match Swedish ones.
   *
   * American eggs are smaller: USDA's "medium" is 44 g where a Swedish M egg is
   * about 50 g shelled — which is USDA's "large". Falling back to the medium
   * portion would make every "2 ägg" 12 g light. Null means USDA's portion table
   * is trusted as-is, which is the normal case.
   */
  pieceGrams: z.number().positive().nullable().default(null),
  /** Where `pieceGrams` came from. Required alongside it, so it is never a bare number. */
  pieceGramsNote: z.string().default(''),

  /**
   * Density in g/ml, for dl/msk/tsk on a food whose source has no volume
   * portion to derive one from. Livsmedelsverket never has one, so the entries
   * migrated from USDA carry the density the USDA portion table used to imply;
   * `densityNote` says exactly which portion. Null means "derive or use the
   * table in src/units.ts", which is the USDA case.
   */
  density: z.number().positive().nullable().default(null),
  densityNote: z.string().default(''),
  /**
   * What one of a unit weighs, typed by the user on the recipe page (2026-11-14: "1 dl
   * gräddfil väger 97 g"). Beats everything else for that unit — USDA's portions, the piece
   * weight, the density — because it is the user's own scale. Keyed by the unit as written
   * in recipes ("dl", "st", "klyfta"); mass units never.
   */
  unitGrams: z.record(z.string().min(1), z.number().positive()).optional(),
  /**
   * Meat on the bone: counted by the weight as bought, bone included, and `per100g` is already
   * the label's (per 100 g eaten) times this share. Kept so a refresh scales the new label the
   * same way and "Byt" between filé and med ben can hold the grams of meat.
   */
  edibleShare: z.number().min(0.1).max(1).optional(),
  /**
   * The word a recipe title uses for it, lower case ("kycklingben", "ris"), when its name is not
   * one word (src/title.ts): swapping it in a recipe swaps the word in the title.
   */
  titleName: z.string().min(1).optional(),
  /** Varor's heading for one on no shelf ("Bakning" for torrjäst); see CatalogShelf.department. */
  department: z.string().min(1).optional(),
  /**
   * The category it lies in (data/katalog/): there is one list of varor, and each lies in one place in it (2026-12-30, the user).
   * What is in the same category can be chosen instead of it (Byt), unless the category is `mixed`.
   */
  shelf: SlugSchema.optional(),
  /** The packs it is usually sold in, whoever makes it: "2dl", "5dl". For what Handla says to buy. */
  sizes: z.array(z.string().min(1)).optional(),
  /** Pasta, ris and bread to bake: minutes in the pot or oven as the packet says, from–to. */
  cookMinutes: z.tuple([z.number().positive(), z.number().positive()]).optional(),

  image: ImageSchema.nullable().default(null),
  notes: z.string().default(''),

  /** A 'Blandning' entry (Köttfärs): the two saved ingredients it is made of. per100g is the 50/50 blend. */
  blend: z.object({ beef: SlugSchema, pork: SlugSchema }).optional(),

  /**
   * When the USDA figures were last pulled. USDA re-analyses Foundation foods
   * roughly twice a year, so these are stable rather than immutable — this is
   * what makes a deliberate refresh possible.
   */
  resolvedAt: IsoDateSchema,
})
export type PantryIngredient = z.infer<typeof PantryIngredientSchema>

/** kcal per 100 g — the headline number in the ingredient grid. */
export const kcalPer100g = (ingredient: PantryIngredient): number => ingredient.per100g.kcal
