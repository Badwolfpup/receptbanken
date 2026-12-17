/**
 * Turning "2 msk" and "1 gul lök" into grams.
 *
 * This is where recipe calorie counts actually go wrong, so the rules here are
 * deliberately conservative: every conversion either has a defensible source or
 * it throws. Nothing is guessed silently.
 *
 * Two measurement systems meet here and they are not the same system. Recipes are
 * written in Swedish metric spoons — msk is exactly 15 ml, tsk 5 ml, krm 1 ml, dl
 * 100 ml. USDA is US customary — a tablespoon is 14.787 ml and a cup is 236.6 ml.
 * Matching "msk" against USDA's "tbsp" portion would quietly serve American
 * tablespoons, and matching "dl" against "cup" would be wrong by a factor of 2.4.
 *
 * So metric volumes never use a USDA portion directly. Instead the portion is used
 * to *derive a density* for that specific ingredient, and the density is applied to
 * the real metric volume. USDA saying "1 tbsp honey = 21 g" tells us honey is
 * 21 / 14.787 = 1.42 g/ml, and 1 msk of it is therefore 15 x 1.42 = 21.3 g. That is
 * both ingredient-specific and unit-correct, and the working goes in the file.
 *
 * Resolution order, most trustworthy first:
 *   1. Mass units       — arithmetic, no assumptions.
 *   2. Piece units      — USDA foodPortion only; there is no general rule for what
 *                         a "medelstor" anything weighs. An unqualified count
 *                         ("2 ägg") may fall back to the medium portion, stated
 *                         outright in the note.
 *   3. Metric volume    — density implied by a USDA volume portion, else the
 *                         density table.
 *   4. US volume        — USDA foodPortion directly, else the density table.
 *   5. Throw            — asks for an explicit gram weight rather than assume.
 */

import type { Portion } from './schema.ts'

/** Structurally identical to USDA's own portion shape, so either can be passed in. */
type UsdaPortion = Portion

export const MASS_TO_GRAMS: Readonly<Record<string, number>> = {
  g: 1, gram: 1, grams: 1,
  hg: 100, hekto: 100, hektogram: 100,
  kg: 1000, kilo: 1000, kilogram: 1000, kilograms: 1000,
  mg: 0.001,
  oz: 28.349523125, ounce: 28.349523125, ounces: 28.349523125,
  lb: 453.59237, lbs: 453.59237, pound: 453.59237, pounds: 453.59237,
}

/** Swedish metric spoons and measures. Exact by definition, not approximations. */
export const METRIC_VOLUME_TO_ML: Readonly<Record<string, number>> = {
  krm: 1, kryddmatt: 1, 'kryddmått': 1,
  tsk: 5, tesked: 5, teskedar: 5,
  msk: 15, matsked: 15, matskedar: 15,
  cl: 10, centiliter: 10,
  dl: 100, deciliter: 100,
  ml: 1, milliliter: 1, milliliters: 1,
  l: 1000, liter: 1000, liters: 1000, litre: 1000, litres: 1000,
}

/** US customary volumes, kept separate because they are genuinely different sizes. */
export const US_VOLUME_TO_ML: Readonly<Record<string, number>> = {
  tsp: 4.92892159375, teaspoon: 4.92892159375, teaspoons: 4.92892159375,
  tbsp: 14.78676478125, tablespoon: 14.78676478125, tablespoons: 14.78676478125,
  cup: 236.5882365, cups: 236.5882365,
  'fl-oz': 29.5735295625, 'fl oz': 29.5735295625,
  pint: 473.176473, pints: 473.176473,
  quart: 946.352946, quarts: 946.352946,
}

/**
 * Densities in g/ml, only reached when USDA has no volume portion to derive one from.
 *
 * Keyed in both Swedish and English and matched as a substring of the ingredient
 * name, longest key first, so "olivolja" beats the generic "olja". The matched key
 * always goes into the conversion note, so a bad match is visible in the recipe file
 * rather than buried.
 */
export const DENSITY_G_PER_ML: Readonly<Record<string, number>> = {
  // Vätskor / liquids
  vatten: 1.0, water: 1.0,
  buljong: 1.0, stock: 1.0, broth: 1.0,
  // Koncentrerad flytande fond (Garant/Touch of Taste, 180 ml till 4 l): sirapsaktig och salt, ~1,15 som soja.
  fond: 1.15,
  'mjölk': 1.03, mjolk: 1.03, milk: 1.03,
  'grädde': 1.01, gradde: 1.01, cream: 1.01,
  'crème fraiche': 1.02, 'creme fraiche': 1.02,
  yoghurt: 1.03, yogurt: 1.03,
  kokosmjölk: 1.0, kokosmjolk: 1.0, 'coconut milk': 1.0,
  vin: 0.99, wine: 0.99,
  'vinäger': 1.01, vinager: 1.01, vinegar: 1.01,
  sushivinäger: 1.15, 'sushi vinegar': 1.15,
  chiafrön: 0.8, chiafron: 0.8, 'chia seeds': 0.8,
  soja: 1.15, 'soy sauce': 1.15,
  fisksås: 1.2, 'fish sauce': 1.2,
  olivolja: 0.918, rapsolja: 0.92, sesamolja: 0.92, solrosolja: 0.92, olja: 0.918,
  'olive oil': 0.918, 'vegetable oil': 0.92, 'sesame oil': 0.92, oil: 0.918,
  'smält smör': 0.911, 'melted butter': 0.911,
  ghee: 0.91, 'clarified butter': 0.91,
  honung: 1.42, honey: 1.42,
  'lönnsirap': 1.32, 'maple syrup': 1.32,
  sirap: 1.4, molasses: 1.4,
  tomatpuré: 1.1, tomatpure: 1.1, 'tomato paste': 1.1, 'tomato puree': 1.05,
  // Bär och konserver, där USDA saknar volymportion att härleda täthet ur.
  // Ungefärliga men rimliga: 1 dl blåbär väger ~65 g, 1 dl krossade tomater
  // ~100 g eftersom det i praktiken är tomatpulp, 1 dl avrunna kikärtor ~85 g.
  'blåbär': 0.65, blabar: 0.65, blueberries: 0.65,
  'krossade tomater': 1.0, tomatkross: 1.0, 'crushed tomatoes': 1.0,
  ketchup: 1.14,
  senap: 1.1, mustard: 1.1,
  // Willys deklarerar en del flasksåser per 100 ml. Tätheterna är USDA:s
  // portioner för samma slags produkt: majonnäs 220 g/kopp (SR 171009),
  // thousand island 250 g/kopp, chilisås 273 g/kopp (SR 171595), tacosås
  // 259 g/kopp (SR 174524).
  'majonnäs': 0.93, majonnas: 0.93, mayonnaise: 0.93,
  dressing: 1.06,
  'chilisås': 1.15, chilisas: 1.15,
  'tacosås': 1.1, tacosas: 1.1,
  bearnaise: 1.0, 'béarnaise': 1.0,
  // Kryddpastor: täta, vattenbaserade pastor, ungefär som tomatpuré.
  sambal: 1.05, currypasta: 1.0, 'curry paste': 1.0,
  tzatziki: 1.03, 'bbq': 1.2, grillsås: 1.2, gochujang: 1.25, lingon: 1.3, sylt: 1.3, soppbas: 1.1, kimchi: 1.0,
  'kikärt': 0.85, kikart: 0.85, chickpeas: 0.85,
  // Torrvaror / dry goods
  vetemjöl: 0.53, vetemjol: 0.53, mjöl: 0.53, mjol: 0.53,
  'all-purpose flour': 0.53, 'plain flour': 0.53, flour: 0.53,
  'farinsocker': 0.93, 'brown sugar': 0.93,
  strösocker: 0.845, strosocker: 0.845, socker: 0.845,
  'granulated sugar': 0.845, sugar: 0.845,
  salt: 1.217,
  ris: 0.85, rice: 0.85,
  havregryn: 0.4, 'rolled oats': 0.4, oats: 0.4,
  kakao: 0.51, 'cocoa powder': 0.51,
  // 1 dl potatismjöl väger cirka 80 g; utan egen rad fick det vetemjölets täthet.
  potatismjöl: 0.8, potatismjol: 0.8,
  majsstärkelse: 0.63, maizena: 0.63, cornstarch: 0.63, cornflour: 0.63,
}

/**
 * Swedish measure words mapped to the English wording USDA uses in its portion
 * descriptions. Only piece units belong here — a Swedish "klyfta" and a USDA
 * "clove" are the same physical thing, whereas a msk and a tbsp are not.
 */
export const UNIT_ALIASES: Readonly<Record<string, string>> = {
  st: 'piece', stycken: 'piece', styck: 'piece',
  hel: 'whole', hela: 'whole',
  medelstor: 'medium', mellanstor: 'medium',
  stor: 'large', stora: 'large',
  liten: 'small', små: 'small', sma: 'small',
  klyfta: 'clove', klyftor: 'clove',
  skiva: 'slice', skivor: 'slice',
  kvist: 'sprig', kvistar: 'sprig',
  stjälk: 'stalk', stjalk: 'stalk', stjälkar: 'stalk',
  huvud: 'head',
  burk: 'can', burkar: 'can',
  paket: 'package', förpackning: 'package',
  nypa: 'pinch', nypor: 'pinch',
  'näve': 'handful', nave: 'handful',
  filé: 'fillet', file: 'fillet', filéer: 'fillet',
}

/**
 * Piece units that carry no size with them. "2 ägg" says how many, not how big,
 * so these may fall back to USDA's medium portion; "stor" and "liten" may not.
 */
export const GENERIC_PIECE_UNITS: ReadonlySet<string> = new Set(['piece', 'pieces', 'each', 'whole'])

/** Piece words that name a size. A single `pieceGrams` cannot stand in for these. */
export const SIZED_PIECE_UNITS: ReadonlySet<string> = new Set(['medium', 'large', 'small', 'extra-large'])

/**
 * Units that describe a countable piece rather than a measure. These can only be
 * resolved from a USDA portion — there is no general rule for how much a
 * "medelstor" anything weighs.
 */
export const PIECE_UNITS: ReadonlySet<string> = new Set([
  'medium', 'large', 'small', 'extra-large',
  'whole', 'piece', 'pieces', 'each',
  'clove', 'cloves', 'slice', 'slices',
  'sprig', 'sprigs', 'stalk', 'stalks', 'stick', 'sticks',
  'bunch', 'head', 'ear', 'fillet', 'fillets', 'breast', 'thigh', 'thighs',
  'can', 'cans', 'package', 'packages', 'sheet', 'sheets',
  'pinch', 'handful', 'dash',
])

/** Lowercase, trim, strip a trailing period, then apply the Swedish alias table. */
export function normalizeUnit(unit: string): string {
  const cleaned = unit.trim().toLowerCase().replace(/\.$/, '')
  return UNIT_ALIASES[cleaned] ?? cleaned
}

export type GramResolution = {
  grams: number
  note: string
}

const trim = (n: number): number => Math.round(n * 100) / 100
const trim3 = (n: number): number => Math.round(n * 1000) / 1000

/**
 * Numbers inside conversion notes are read by a Swedish user in the app, so they
 * take a decimal comma. "1,2 dl" — not "1.2 dl".
 */
const svNumber = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 3 })
const sv = (value: number): string => svNumber.format(value)

// ---------------------------------------------------------------------------
// USDA portion matching
// ---------------------------------------------------------------------------

const describePortion = (portion: UsdaPortion): string =>
  portion.modifier || portion.portionDescription || portion.measureUnitName || 'portion'

/** Score how well a USDA portion describes the requested unit. Higher is better; 0 is no match. */
function scorePortion(portion: UsdaPortion, unit: string): number {
  // SR Legacy leaves measureUnit.name as "undetermined" and puts the real text in
  // modifier; Survey (FNDDS) uses portionDescription. Search all of them.
  const haystacks = [portion.modifier, portion.measureUnitName, portion.portionDescription]
    .filter((s): s is string => Boolean(s))
    .map((s) => s.toLowerCase())

  let best = 0
  for (const text of haystacks) {
    if (text === unit) best = Math.max(best, 100)
    // "medium (2-1/2" dia)" should match unit "medium"
    else if (text.startsWith(`${unit} `) || text.startsWith(`${unit},`) || text.startsWith(`${unit}(`)) {
      best = Math.max(best, 80)
    } else if (new RegExp(`\\b${unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text)) {
      best = Math.max(best, 50)
    }
  }
  return best
}

/**
 * Find the USDA portion that best describes `unit`, or null.
 * Prefers plain descriptions ("medium") over qualified ones ("medium, chopped").
 */
export function findPortion(portions: readonly UsdaPortion[], unit: string): UsdaPortion | null {
  let best: UsdaPortion | null = null
  let bestScore = 0
  for (const portion of portions) {
    if (portion.gramWeight <= 0 || portion.amount <= 0) continue
    const score = scorePortion(portion, unit)
    if (score > bestScore) {
      best = portion
      bestScore = score
    }
  }
  return bestScore > 0 ? best : null
}

/**
 * Derive this ingredient's density from whichever US volume portion USDA reports.
 *
 * Larger measures are preferred: a cup is weighed more precisely, in relative terms,
 * than a teaspoon, and rounding in USDA's published gram weight matters less.
 */
export function impliedDensity(
  portions: readonly UsdaPortion[],
): { density: number; source: string } | null {
  const candidates: [string, number][] = [
    ['cup', US_VOLUME_TO_ML['cup']!],
    ['tbsp', US_VOLUME_TO_ML['tbsp']!],
    ['tsp', US_VOLUME_TO_ML['tsp']!],
    ['fl oz', US_VOLUME_TO_ML['fl-oz']!],
  ]

  for (const [unit, ml] of candidates) {
    const portion = findPortion(portions, unit)
    if (!portion) continue
    const density = portion.gramWeight / (portion.amount * ml)
    // A plausibility gate. Nothing in a kitchen is lighter than puffed air or
    // denser than syrup; anything outside this range means the portion was
    // misread rather than that the ingredient is exotic.
    if (density < 0.05 || density > 2.2) continue
    return {
      density: trim3(density),
      source: `USDA foodPortion "${describePortion(portion)}" = ${sv(portion.gramWeight)} g per ${sv(portion.amount)}`,
    }
  }
  return null
}

export function tableDensity(ingredientName: string): { key: string; density: number } | null {
  const name = ingredientName.toLowerCase()
  const keys = Object.keys(DENSITY_G_PER_ML).sort((a, b) => b.length - a.length)
  for (const key of keys) {
    if (name.includes(key)) return { key, density: DENSITY_G_PER_ML[key]! }
  }
  return null
}

// ---------------------------------------------------------------------------

/**
 * Resolve a quantity + unit to grams, showing its working.
 * Throws with an actionable message when no defensible conversion exists.
 */
export type ResolveOverrides = {
  /** Weight of one piece, for foods where USDA's sizes are not Swedish ones (or where there is no portion table at all). */
  pieceGrams?: number | null
  /** Where that weight came from. Goes into the conversion note verbatim. */
  pieceGramsNote?: string
  /** g/ml, for sources with no volume portion (Livsmedelsverket). Beats the table, never a USDA-derived density. */
  density?: number | null
  densityNote?: string
  /** What one of a unit weighs, typed by the user (`unitGrams` on the entry). Beats all of the above. */
  unitGrams?: Readonly<Record<string, number>>
}

/** The overrides a pantry entry carries, in the shape resolveGrams wants. */
export const overridesFor = (entry: {
  pieceGrams: number | null
  pieceGramsNote: string
  density: number | null
  densityNote: string
  unitGrams?: Readonly<Record<string, number>>
}): ResolveOverrides => ({
  pieceGrams: entry.pieceGrams,
  pieceGramsNote: entry.pieceGramsNote,
  density: entry.density,
  densityNote: entry.densityNote,
  unitGrams: entry.unitGrams,
})

/** The user's own weight for one of a unit, if they gave one (mass units never have one). */
export const typedUnitGrams = (unit: string, overrides: ResolveOverrides): number | undefined =>
  MASS_TO_GRAMS[normalizeUnit(unit)] === undefined
    ? (overrides.unitGrams?.[unit] ?? overrides.unitGrams?.[normalizeUnit(unit)])
    : undefined

export function resolveGrams(
  quantity: number,
  rawUnit: string,
  ingredientName: string,
  portions: readonly UsdaPortion[] = [],
  overrides: ResolveOverrides = {},
): GramResolution {
  const unit = normalizeUnit(rawUnit)

  // 1. Mass — no assumptions involved.
  const massFactor = MASS_TO_GRAMS[unit]
  if (massFactor !== undefined) {
    const grams = trim(quantity * massFactor)
    return {
      grams,
      note: massFactor === 1
        ? 'vägd direkt'
        : `${sv(quantity)} ${rawUnit} = ${sv(grams)} g (${sv(massFactor)} g per ${unit})`,
    }
  }

  // 1b. The user's own weight for this unit, typed on the recipe page: their scale beats every table.
  const typed = typedUnitGrams(rawUnit, overrides)
  if (typed !== undefined) {
    const grams = trim(quantity * typed)
    return { grams, note: `${sv(quantity)} ${rawUnit} = ${sv(grams)} g (1 ${rawUnit} = ${sv(typed)} g, angivet i appen)` }
  }

  // 2. Countable pieces — USDA's own table or nothing.
  if (PIECE_UNITS.has(unit)) {
    const portion = findPortion(portions, unit)
    if (portion) {
      const perUnit = portion.gramWeight / portion.amount
      const grams = trim(quantity * perUnit)
      return {
        grams,
        note: `${sv(quantity)} ${rawUnit} = ${sv(grams)} g (USDA foodPortion "${describePortion(portion)}" = ${sv(portion.gramWeight)} g per ${sv(portion.amount)})`,
      }
    }

    /*
     * "2 ägg" is how a Swedish recipe counts eggs — not "2 stora ägg". USDA has no
     * "piece" portion for such foods, only medium/large/small, so an unqualified
     * count falls back to the medium one.
     *
     * This is the single place here that assumes anything, and it is allowed only
     * because the assumption is both conventional and stated outright in the note,
     * so a reader can disagree with it. It never reaches for large or small — those
     * are choices the recipe should make explicitly.
     */
    // An explicit weight beats USDA's medium, because sometimes USDA's medium is
    // simply not what a Swede is holding — and for Livsmedelsverket records,
    // which have no portion table, it is the only way a piece resolves. It
    // covers the unsized piece words (st, klyfta, skiva) but never "stor" or
    // "liten": those name a size the entry's one weight cannot honour.
    if (overrides.pieceGrams && !SIZED_PIECE_UNITS.has(unit)) {
      const grams = trim(quantity * overrides.pieceGrams)
      const why = overrides.pieceGramsNote || 'angiven styckvikt'
      return {
        grams,
        note: `${sv(quantity)} ${rawUnit} = ${sv(grams)} g (${sv(overrides.pieceGrams)} g/${rawUnit} — ${why})`,
      }
    }

    if (GENERIC_PIECE_UNITS.has(unit)) {
      const medium = findPortion(portions, 'medium')
      if (medium) {
        const perUnit = medium.gramWeight / medium.amount
        const grams = trim(quantity * perUnit)
        return {
          grams,
          note: `${sv(quantity)} ${rawUnit} = ${sv(grams)} g (antaget medelstor: USDA foodPortion "${describePortion(medium)}" = ${sv(medium.gramWeight)} g per ${sv(medium.amount)})`,
        }
      }
    }

    throw new Error(
      `Kan inte omvandla ${sv(quantity)} ${rawUnit} "${ingredientName}" till gram: ` +
        `källan saknar en "${unit}"-portion för det här livsmedlet. ` +
        `Sätt pieceGrams på ingrediensen, välj en annan post, eller ange "grams" explicit i utkastet.`,
    )
  }

  // 3. Metric volume — never a US portion directly; derive a density and apply it
  //    to the real metric volume.
  const metricMl = METRIC_VOLUME_TO_ML[unit]
  if (metricMl !== undefined) {
    const volume = trim(quantity * metricMl)

    if (overrides.density) {
      const why = overrides.densityNote || 'angiven täthet'
      return {
        grams: trim(volume * overrides.density),
        note: `${sv(quantity)} ${rawUnit} = ${sv(volume)} ml x ${sv(overrides.density)} g/ml (${why}) = ${sv(trim(volume * overrides.density))} g`,
      }
    }

    const derived = impliedDensity(portions)
    if (derived) {
      return {
        grams: trim(volume * derived.density),
        note: `${sv(quantity)} ${rawUnit} = ${sv(volume)} ml x ${sv(derived.density)} g/ml (täthet härledd ur ${derived.source}) = ${sv(trim(volume * derived.density))} g`,
      }
    }

    const table = tableDensity(ingredientName)
    if (table) {
      return {
        grams: trim(volume * table.density),
        note: `${sv(quantity)} ${rawUnit} = ${sv(volume)} ml x ${sv(table.density)} g/ml (täthetstabell: "${table.key}") = ${sv(trim(volume * table.density))} g`,
      }
    }

    throw new Error(
      `Kan inte omvandla ${sv(quantity)} ${rawUnit} "${ingredientName}" till gram: ` +
        `ingen täthet är känd för livsmedlet (ingen volymportion i källan, ingen density på ingrediensen). ` +
        `Sätt density på ingrediensen, lägg till en täthet i DENSITY_G_PER_ML i src/units.ts, eller ange "grams" explicit i utkastet.`,
    )
  }

  // 4. US customary volume — USDA's portion is already in these units.
  const usMl = US_VOLUME_TO_ML[unit]
  if (usMl !== undefined) {
    const portion = findPortion(portions, unit)
    if (portion) {
      const perUnit = portion.gramWeight / portion.amount
      const grams = trim(quantity * perUnit)
      return {
        grams,
        note: `${sv(quantity)} ${rawUnit} = ${sv(grams)} g (USDA foodPortion "${describePortion(portion)}" = ${sv(portion.gramWeight)} g per ${sv(portion.amount)})`,
      }
    }
    const table = tableDensity(ingredientName)
    if (table) {
      const volume = trim(quantity * usMl)
      return {
        grams: trim(volume * table.density),
        note: `${sv(quantity)} ${rawUnit} = ${sv(volume)} ml x ${sv(table.density)} g/ml (täthetstabell: "${table.key}") = ${sv(trim(volume * table.density))} g`,
      }
    }
  }

  // 5. Refuse to guess.
  throw new Error(
    `Kan inte omvandla ${sv(quantity)} ${rawUnit} "${ingredientName}" till gram: ` +
      `okänd enhet "${rawUnit}". Använd en viktenhet (g, hg, kg), ett mått ` +
      `(krm, tsk, msk, dl, l), en styckenhet (st, klyfta, medelstor), ` +
      `eller ange "grams" explicit i utkastet.`,
  )
}
