/**
 * The food tables of the other languages (2026-12-31), for what the everyday goods (src/goods.ts) do not have. Swedish
 * asks Livsmedelsverket (scripts/lib/slv.ts). CoFID, BLS and Ciqual are files and come with the program; the Spanish and
 * the Italian table may be used but not given on, so each program asks for them at their own sites (server/liveTables.ts).
 */
import { goodCalled, goodWithin, slugOfName, wordsIn } from '../src/goods.ts'
import { isoDay, language, say, type Language } from '../src/language.ts'
import { guessed, LOOSE_DEFAULT } from '../src/rough.ts'
import { SCHEMA_VERSION, type FoodTable, type Nutrients, type PantryIngredient } from '../src/schema.ts'
import { bedcaFood, bedcaFoods, bdaFood, bdaFoods } from './liveTables.ts'
import DE_FOODS from './livsmedel/de.json'
import EN_FOODS from './livsmedel/en.json'
import FR_FOODS from './livsmedel/fr.json'

type Row = readonly [code: string, name: string, kcal: number, protein: number, carbs: number, fat: number]
/** A food's number in its table with a last figure of its own: 9, since the goods have the others. */
type Named = { id: number; name: string; kcal: number | null }
type Food = Named & { words: string[] }

type Table = {
  name: FoodTable
  list: () => Promise<readonly Named[]>
  figures: (id: number) => Promise<Nutrients>
  /** Said of it as it is bought. */
  plain: RegExp
  /** What may stand in its name without making it another thing. */
  extras: string
  /** What is no part of its name on a shopping list. */
  unsaid: RegExp
}

const figuresOf = ([, , kcal, protein, carbs, fat]: Row): Nutrients => ({ kcal, protein, carbs, fat, fiber: null, sugar: null, satFat: null, sodium: null })
function fromFile(rows: readonly Row[], numberOf: (code: string) => number): Pick<Table, 'list' | 'figures'> {
  const byId = () => new Map(rows.map((row) => [numberOf(row[0]) * 10 + 9, row]))
  let known: ReturnType<typeof byId> | null = null
  const all = () => (known ??= byId())
  return {
    list: async () => [...all()].map(([id, [, name, kcal]]) => ({ id, name, kcal })),
    figures: async (id) => {
      const row = all().get(id)
      if (!row) throw new Error(say('Den varan finns inte längre.'))
      return figuresOf(row)
    },
  }
}

const TABLES: Readonly<Record<Exclude<Language, 'sv'>, Table>> = {
  en: {
    name: 'CoFID',
    // "13-145" is 130145.
    ...fromFile(EN_FOODS as unknown as Row[], (code) => {
      const [group, number] = code.split('-').map(Number)
      return group! * 10_000 + number!
    }),
    plain: /\braw\b/i,
    extras: 'raw flesh only average fresh dried flake skin peeled boiled canned drained whole ground powder and in water',
    unsaid: /, (?:raw|flesh only|average|flesh and skin)\b/gi,
  },
  de: {
    name: 'BLS',
    // "D6A3000": read as a number in thirty-six figures.
    ...fromFile(DE_FOODS as unknown as Row[], (code) => [...code.slice(1)].reduce((sum, c) => sum * 36 + parseInt(c, 36), code.charCodeAt(0) - 64)),
    plain: /\broh\b/i,
    extras: 'roh frisch getrocknet Konserve abgetropft geschält ganz gemahlen Pulver mit ohne Haut Fleisch mittelfett reif Teigware und in',
    unsaid: /,? (?:roh|frisch|Konserve|abgetropft|mittelfett)\b(?:,(?= ))?/gi,
  },
  fr: {
    name: 'Ciqual',
    ...fromFile(FR_FOODS as unknown as Row[], Number),
    plain: /\bcrue?s?\b/i,
    extras: 'cru crue crus crues frais fraîche sec sèche séché séchée pulpe peau chair viande avec sans et ou appertisé appertisée égoutté égouttée poudre moulu moulue entier entière dénoyauté dénoyautée préemballé préemballée rayon ambiant nature surgelé surgelée',
    unsaid: /, ?(?:crue?s?|préemballée?s?|appertisée?s?|égouttée?s?|pulpe(?: et peau)?|chair(?: et peau)?|sans peau|avec peau|viande|rayon frais|surgelée?s?)(?!\p{L})/giu,
  },
  es: {
    name: 'BEDCA',
    list: bedcaFoods,
    figures: bedcaFood,
    plain: /\bcrud[oa]s?\b/i,
    extras: 'crudo cruda fresco fresca seco seca natural genérico entero entera con sin piel hueso en conserva escurrido polvo molido semilla parte especificar',
    unsaid: /, ?(?:crud[oa]s?|genéric[oa]s?|fresc[oa]s?|sin especificar|parte sin especificar|semillas?)(?!\p{L})/giu,
  },
  it: {
    name: 'BDA',
    list: bdaFoods,
    figures: bdaFood,
    plain: /\bcrud[oaei]\b/i,
    extras: 'crudo cruda crudi crude fresco fresca freschi secco secca secchi intero intera senza con pelle buccia grasso visibile polpa e in polvere macinato',
    unsaid: /, ?(?:crud[oaei]|fresc(?:o|a|hi|he)|sola polpa|polpa|senza (?:pelle|buccia|grasso visibile))(?!\p{L})/giu,
  },
}

/** Null in Swedish. */
export const tableHere = (): Table | null => (language() === 'sv' ? null : TABLES[language() as Exclude<Language, 'sv'>])

let known: { of: Language; foods: Food[] } | null = null
async function foods(): Promise<Food[]> {
  const of = language(), table = tableHere()
  if (!table) return []
  if (known?.of !== of) {
    const list = await table.list()
    const made = list.map((f) => ({ ...f, words: wordsIn(f.name) })).filter((f) => f.words.length > 0)
    // A site out of reach answers with nothing, and is asked again another time.
    if (made.length === 0) return []
    known = { of, foods: made }
  }
  return known.foods
}

/** For the user's own search: every word begins one of the name's, what is raw and what begins so first. */
export async function searchFoods(query: string, most = 10): Promise<Named[]> {
  const wanted = wordsIn(query)
  if (wanted.join('').length < 2) return []
  const { plain } = tableHere()!
  const weight = (f: Food) => f.name.length + (f.words[0]!.startsWith(wanted[0]!) ? 0 : 40) + (plain.test(f.name) ? -15 : 0)
  return (await foods())
    .filter((f) => wanted.every((w) => f.words.some((x) => x.startsWith(w))))
    .sort((a, b) => weight(a) - weight(b))
    .slice(0, most)
    .map(({ id, name, kcal }) => ({ id, name, kcal }))
}

/** The food that is just this, however it is prepared; nothing in its name may make it another. */
export async function foodCalled(name: string): Promise<number | null> {
  const wanted = wordsIn(name)
  if (wanted.length === 0) return null
  const { plain, extras } = tableHere()!
  const may = new Set([...extras.split(' ').map((w) => w.toLowerCase()), ...wordsIn(extras)])
  const hits = (await foods()).flatMap((f) => {
    if (!wanted.every((w) => f.words.includes(w))) return []
    const more = f.words.filter((w) => !wanted.includes(w) && !may.has(w))
    return more.length === 0 ? [{ id: f.id, weight: f.words.length - (plain.test(f.name) ? 4 : 0) }] : []
  })
  return hits.sort((a, b) => a.weight - b.weight)[0]?.id ?? null
}

/** Its wording as a name on a shopping list: "Turbot, raw" is Turbot. */
export const foodName = (wording: string): string => wording.replace(tableHere()!.unsaid, '').trim().slice(0, 80) || wording

export async function foodEntry(id: number, name: string): Promise<PantryIngredient> {
  const table = tableHere()!
  const food = (await foods()).find((f) => f.id === id)
  if (!food) throw new Error(say('Den varan finns inte längre.'))
  const like = goodCalled(name) ?? goodWithin(name)
  const today = isoDay(new Date())
  return {
    schemaVersion: SCHEMA_VERSION,
    id: slugOfName(name) || 'vara',
    name,
    aliases: [],
    category: like?.category ?? 'skafferi',
    ...(like?.shelf ? { shelf: like.shelf } : {}),
    fdcId: id,
    fdcDataType: table.name,
    fdcDescription: food.name,
    per100g: await table.figures(id),
    portions: [],
    units: [...(like?.piece ? ['st'] : []), 'g', 'ml', 'msk', 'tsk'],
    defaultQuantity: like?.piece ? 1 : 100,
    pieceGrams: like?.piece ?? null,
    pieceGramsNote: like?.piece ? `${guessed()}.` : '',
    density: like?.density ?? LOOSE_DEFAULT,
    densityNote: `${guessed()}.`,
    image: null,
    notes: say('Sparad när ett recept hämtades {0}.', today),
    resolvedAt: today,
  }
}
