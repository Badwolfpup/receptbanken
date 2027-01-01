/**
 * A recipe from elsewhere made into one of ours by an AI (2026-12-30). It is told our rules and every vara there
 * is, and answers in a fixed format. It judges; the program does all the arithmetic, checks the answer and
 * sends back what is wrong, at most twice.
 */
import { cutsOf, meatRow } from '../../src/meat.ts'
import { choose, pricedRow, rowOf, says, type Choice, type Option } from '../../src/choices.ts'
import { freeRow } from '../../src/freeRow.ts'
import {
  MAKES_UNITS, RecipeSchema, SCHEMA_VERSION, deriveNutrition,
  type Ingredient, type PantryIngredient, type Recipe, type Step,
} from '../../src/schema.ts'
import { SERVING_SECTION, isServingBase } from '../../src/servingBase.ts'
import { cookRows, stepNeeds } from '../../mobile/cooking.ts'
import type { Method } from '../../src/method.ts'
import { MARINADE_SECTION, SAUCE_SECTION } from '../../src/parts.ts'
import { plannedSteps } from '../../src/stepPlan.ts'
import { overridesFor, resolveGrams } from '../../src/units.ts'
import { checkSteps, type StepData } from '../stepCheck.ts'
import type { Change } from './change.ts'
import { language, type Language } from '../../src/language.ts'
import { ask, type Block, type Effort, type Message, type Purse } from './client.ts'
import type { Goods } from './goods.ts'
import type { Original } from './original.ts'
import { told, tongueOf } from './tongue.ts'

export type Band = { min: number; max: number }

const RULES = `Du gör om recept från andra källor till recept i en svensk receptbank. Du får ett originalrecept och svarar med hela receptet i det format som är bestämt. Programmet räknar alla kalorier och vikter själv ur dina rader, så din uppgift är att välja rätt vara, rätt mängd och skriva stegen.

# Varorna
- Varje rad pekar på en vara i listan längst ner, med dess id. Läs originalets egna ord och välj det som faktiskt menas: "färs" i en taco är köttfärs, "grädde" i en gryta är matlagningsgrädde.
- Allt i originalets ingredienslista ska vara med i receptet, också det som bara är till servering eller några droppar. Gå igenom originalets lista rad för rad innan du svarar.
- Finns inte varan i listan men väl samma sak i en annan sort (schalottenlök och gul lök, penne och rigatoni): ta den.
- Örter och kryddor: är det originalet säger färskt men finns bara torkat i listan, eller tvärtom, tar du samma krydda i den form som finns och räknar om mängden: en tredjedel så mycket torkad som färsk, och färsk läggs i sist. Byt aldrig till en annan krydda. Finns den inte i någon form skrivs den i missing, utan val.
- Är det närmaste i listan något annat, som smakar eller köps som något annat (calvados är inte äppelcider): ha kvar originalets vara. Skriv den i missing, med originalets namn, mängd och enhet och samma part som en rad har. Programmet försöker sedan hämta den, och hittar det ingenting står den i ingredienserna och på inköpslistan ändå, men räknas inte. Nämn den i stegen som allt annat.
- För varje vara i missing säger du också hur den letas upp. kind är "krydda" (kryddor och örter), "råvara" (kött, fisk, grönsaker, frukt, mjöl, frön: det som inte är tillagat) eller "förpackat" (allt annat). search är det kortaste svenska ord man hittar den med i en butik, utan mängd och beskrivning: "tryffelolja". wider är ett vidare ord för samma slags vara, som en livsmedelstabell skulle ha den under: "vin" för champagne, "olivolja" för tryffelolja. english är två till fyra ord på engelska för en livsmedelstabell: "spices, fenugreek seed". heavy är true om den ger mer än ungefär 50 kcal per portion.
- Varje gång en rad är en annan vara än originalet säger, och det inte är ett val (se Valen), skriver du bytet i swapped: from är originalets ord, to är varan du tog, med sorten utskriven ("torkad dragon"). Ändrade mängder hör inte dit. Annars är den tom.

# Valen
- Där du skulle vilja byta en vara mot en annan får användaren välja. Det gäller två fall, och inga andra:
  - Originalets vara finns inte i listan och står i missing, men något i listan gör samma jobb i rätten. used är då originalets vara (namnet i missing), other är den i listan, och originalIs är "used".
  - Du tar en lättare vara för kaloriernas skull (matlagningsgrädde för vispgrädde). used är den lättare (dess id i rows), other är originalets, och originalIs är "other".
- Är originalets vara en rad och duger som den är finns inget att välja. Högst fyra val, de som märks mest i rätten.
- other har sitt id i listan, eller tomt id och bara ett namn om den inte finns där. Mängden är den som behövs av just den varan, i en av dess enheter.
- word är ordet för used i stegen, i bestämd form: "salvian". Skriv den varan med exakt det ordet i alla steg, aldrig på något annat sätt. otherWord är ordet för other i samma form, så att meningen stämmer om programmet byter det ena mot det andra. Kan samma ord stå för båda ("grädden") skriver du det på båda ställena. Annars får otherWord inte stå i stegen redan.
- Skriv stegen som om used vore det enda som fanns. Nämn aldrig valet i dem, som "eller" eller "om du har".
- Köttfärs är alltid id kottfars, och beefPercent är andelen nötfärs: 50 är blandfärs, 100 nötfärs. På alla andra rader är beefPercent null.
- Örter: ett id som slutar på -torkad är burken, annars är det färskt.
- Mängden står i en av varans egna enheter. Välj den man mäter med i köket: kött i g, lök och paprika i st, grädde i dl, kryddor i tsk eller krm.
- Salt, peppar och fett till stekning är också rader, med en rimlig mängd också när originalet bara säger "efter smak".
- Kontrollera kryddorna mot mängden mat. Är originalets mängd orimlig, rätta den och säg det i notes.
- Grönsaker som är en del av rätten och räknas i st (lök, paprika, morot, zucchini) ska vara minst en halv per portion. Det gäller inte när grönsaken bara smaksätter något annat, som hackad lök i en färsbiff.
- Dela aldrig ett ägg eller en buljongtärning.

# Delarna
- part är rubriken en rad står under. Har rätten en enda del är part tom ("") på raderna.
- Görs delar för sig (gryta och marinad, biffar och sås) har varje del en rubrik: "Gryta", "Marinad", "Sås".
- Det rätten äts med (ris, pasta, nudlar, potatis, bröd) står sist, under exakt "${SERVING_SECTION}", ihop med fett och salt som hör till just det. Bröd till en rätt är butiksbakat-smabrod. Det gäller inte när det är själva rätten: potatisgratäng, pasta carbonara, lasagne, hamburgare, fattiga riddare. Men en köttfärssås eller annan sås som läggs på kokt pasta äts med pastan, också när rätten heter efter den (spaghetti bolognese).
- Sallad, stekt ägg, tzatziki, lingon och annat vid sidan står under "Tillbehör", före ${SERVING_SECTION}. Lägg inte till sådant som originalet inte har.
- Har originalet ett friterat eller krångligt tillbehör vid sidan, fast rätten redan äts med ris eller liknande: ta bort det och säg det i notes.
- Äts en middagsrätt tydligt med något som originalet inte nämner (en curry med ris), lägg till det.

# Kalorierna
- En middag ska hamna på KCAL per portion, med allt som äts till. Behåll originalets antal portioner om det går.
- Är den för tung, ändra det som väger mest i kalorier: mindre olja och smör, matlagningsgrädde i stället för vispgrädde, lite mindre ost, mindre ris eller potatis. Minska inte köttet, fisken eller grönsakerna, och rör inte det som gör rätten till den den är. Är den för lätt, ta mer av det den äts med.
- Är originalet ett bakverk eller en efterrätt: sätt kind till "bak", behåll originalets mängder och bry dig inte om kalorierna. servings är då hur många det blir, och makes vad de räknas i. Annars är kind "mat" och makes null.

# Stegen
- Skriv på enkel svenska i du-form, kort och i den ordning man gör det. Det som tar längst tid börjar först. Allt som står i ingredienserna används i stegen, och inget annat nämns.
- Skriv aldrig ett antal eller en mängd som beror på hur många man lagar för. Programmet ändrar ingredienserna men inte stegen. Säg det per portion ("forma 2 biffar per portion"), eller peka på raden ("yoghurten", "hälften av smöret"). Tider, temperaturer och "högst fyra åt gången" får stå.
- Ugnen skrivs "200° varmluft (220° över-/undervärme)", alltså 20–25° högre inom parentes. Säger originalet bara en temperatur är det vanlig ugnsvärme, och då sänker du 20–25° för varmluften.
- Allt som ska stå i ugnen, airfryern, grytan eller kylen har sin tid i texten. Behåll originalets tider. Säg också hur man ser att det är klart: färg, mjukhet eller kärntemperatur.
- Böj varornas namn som man säger dem: "finhacka de inlagda rödbetorna", aldrig som de står i listan ("rödbetor, skivade"). Säg hur grönsakerna skärs. Läs igenom varje mening och skriv om den som ingen skulle säga.
- Upprepa inte ingrediensernas mängder. Finns samma vara i två delar, säg vilken: "smöret till potatisen".
- Det rätten äts med kan bytas av användaren, och programmet lägger själv in steget där det kokas. Skriv därför aldrig att riset, pastan, nudlarna eller potatisen ska kokas. Skriv i stället {bas}, som blir "riset", {med bas}, som blir "med riset", eller {på bas}, som blir "på riset". Så "servera grytan {med bas}", aldrig "servera grytan med potatisen {med bas}". Minst ett steg, oftast det sista, ska ha ett av dem när det finns en rad under ${SERVING_SECTION}.
- Tillagas det rätten äts med på rättens eget sätt (rostade klyftor, mos), skriv det steget och sätt cooksSide till true. Då kokar programmet ingenting.
- Är huvudråvaran något av de här styckena: CUTS, så kan användaren byta stycke. Skriv då {kött} eller {Kött} ("kycklingfilén") i stället för namnet, {den} för den/dem, {skär} för hela meningen som skär det i bitar, {grad} för kärntemperaturen ("72°", så skriv "tills {kött} är {grad} inuti"), och {ugnstid} (vid 200° varmluft), {stektid} (bitar i het panna) eller {sjudtid} (i sås) i stället för tiden. Använd bara det som passar rätten. Gäller inte färs, korv, fisk och bacon: där skriver du namnet.
- minutes är hur länge steget ungefär tar när texten inte säger någon tid, annars null. Det visas inte för den som lagar. waits är true när steget sköter sig självt (i ugnen, puttra länge, vila). busy är true när man inte kan lämna pannan.

# Airfryern
- Görs rätten i ugnen, eller bara potatisen till den, och går det i en airfryer (kött i bitar, grönsaker, potatis), skriv en egen steglista i airfryerSteps, hel från första hacket till uppläggningen, med marinad och allt, som om ugnslistan inte fanns. Ungefär halva ugnstiden på 180–200°, ett lager med luft emellan, i omgångar om det inte får plats, och samma kärntemperatur. {airtid} ger köttets grader och tid ("190° i 12–16 minuter").
- Gratänger, grytor, soppor och ugnspannkaka görs inte i airfryer: då är airfryerSteps tom.

# Resten
- title: rättens namn, kort, utan reklam. description: en eller två meningar om vad det är och hur det smakar.
- tags: "middag" på varje huvudrätt. Sedan råvaran (kyckling, nöt, fläsk, köttfärs, korv, fisk, vegetariskt), sättet om det är poängen (ugn, gryta, soppa, curry, pasta, slow cooker) och köket (husman, italienskt, asiatiskt, indiskt, franskt, grekiskt, amerikanskt, tex-mex). Hitta inte på andra taggar. Bakning har "bakning", efterrätter "efterrätt", och de har inte "middag".
- prepMinutes är tiden man arbetar, cookMinutes tiden det lagas. Räkna dem ur stegen om originalet inte säger dem.
- notes: vad du ändrat mot originalet och varför, i en till tre korta meningar till den som ska laga. Skriv ingenting om det som står i missing, swapped eller choices: det säger programmet själv. Skriv inga kalorital. Är inget ändrat är den tom.
- photoQuery: två till fyra engelska ord som hittar ett foto av rätten, dess vanligaste namn först.`

const strings = { type: 'array', items: { type: 'string' } }
const object = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const STEP = object({
  text: { type: 'string' },
  minutes: { type: ['integer', 'null'] },
  waits: { type: 'boolean' },
  busy: { type: 'boolean' },
  cooksSide: { type: 'boolean' },
})
const KINDS = ['råvara', 'förpackat', 'krydda'] as const
const schemaFor = (units: readonly string[]) => object({
  title: { type: 'string' },
  description: { type: 'string' },
  kind: { type: 'string', enum: ['mat', 'bak'] },
  servings: { type: 'integer' },
  makes: { anyOf: [{ type: 'string', enum: [...MAKES_UNITS] }, { type: 'null' }] },
  prepMinutes: { type: 'integer' },
  cookMinutes: { type: 'integer' },
  tags: strings,
  cuisine: { type: 'string' },
  rows: { type: 'array', items: object({ part: { type: 'string' }, id: { type: 'string' }, quantity: { type: 'number' }, unit: { type: 'string' }, beefPercent: { type: ['integer', 'null'] } }) },
  missing: { type: 'array', items: object({ part: { type: 'string' }, name: { type: 'string' }, quantity: { type: 'number' }, unit: { type: 'string', enum: [...units] }, kind: { type: 'string', enum: [...KINDS] }, search: { type: 'string' }, wider: { type: 'string' }, english: { type: 'string' }, heavy: { type: 'boolean' } }) },
  swapped: { type: 'array', items: object({ from: { type: 'string' }, to: { type: 'string' } }) },
  choices: { type: 'array', items: object({
    part: { type: 'string' }, used: { type: 'string' }, word: { type: 'string' },
    other: object({ id: { type: 'string' }, name: { type: 'string' }, quantity: { type: 'number' }, unit: { type: 'string' } }),
    otherWord: { type: 'string' }, originalIs: { type: 'string', enum: ['used', 'other'] },
  }) },
  steps: { type: 'array', items: STEP },
  airfryerSteps: { type: 'array', items: STEP },
  notes: { type: 'string' },
  photoQuery: { type: 'string' },
})

export type WrittenStep = { text: string; minutes: number | null; waits: boolean; busy: boolean; cooksSide: boolean }
export type Written = {
  title: string; description: string; kind: 'mat' | 'bak'; servings: number; makes: (typeof MAKES_UNITS)[number] | null
  prepMinutes: number; cookMinutes: number; tags: string[]; cuisine: string
  rows: { part: string; id: string; quantity: number; unit: string; beefPercent: number | null }[]
  missing: { part: string; name: string; quantity: number; unit: string; kind: (typeof KINDS)[number]; search: string; wider: string; english: string; heavy: boolean }[]
  swapped: { from: string; to: string }[]
  choices: { part: string; used: string; word: string; other: { id: string; name: string; quantity: number; unit: string }; otherWord: string; originalIs: 'used' | 'other' }[]
  steps: WrittenStep[]; airfryerSteps: WrittenStep[]; notes: string; photoQuery: string
}

const short = (n: number) => String(Math.round(n * 10) / 10)

/** Every vara on a line of its own: id, name, kcal for 100 g, and its units with what one weighs. */
export function goodsList(pantry: readonly PantryIngredient[]): string {
  const lines = pantry
    .filter((e) => !e.unlisted)
    .sort((a, b) => a.id.localeCompare(b.id, 'sv'))
    .map((e) => {
      const units = e.units.map((unit) => {
        if (unit === 'g') return 'g'
        try {
          return `${unit}=${short(resolveGrams(1, unit, e.name, e.portions, overridesFor(e)).grams)}`
        } catch {
          return unit
        }
      })
      return `${e.id}|${e.name}|${Math.round(e.per100g.kcal)}|${units.join(' ')}`
    })
  return `# Varorna\nid|namn|kcal per 100 g|enheter, med vad en väger i gram\n${lines.join('\n')}`
}

/** The names as a person says them, off the table of cuts. */
const cutNames = (of: Language) => [...new Set(cutsOf(of).map((c) => c.the))].join(', ')

/** What the rules say of two varor of ours: a bank without them has no use for it. */
const rulesFor = (pantry: readonly PantryIngredient[], of: Language): string => {
  const { instead, also } = tongueOf(of)
  const rules = told(RULES, instead) + also
  const has = (id: string) => pantry.some((p) => p.id === id)
  const mince = has('kottfars') ? rules : rules.replace(/- Köttfärs är alltid id kottfars[^\n]*/, '- beefPercent är null på alla rader.')
  return has('butiksbakat-smabrod') ? mince : mince.replace(' Bröd till en rätt är butiksbakat-smabrod.', '')
}

export const fixedText = (pantry: readonly PantryIngredient[], band: Band | null, of: Language = language()): string =>
  `${(band ? rulesFor(pantry, of).replace('KCAL', () => `${band.min}–${band.max} kcal`) : rulesFor(pantry, of).replace(/# Kalorierna\n- En middag[^\n]*\n- Är den för tung[^\n]*\n/, '# Bakning\n')).replace('CUTS', () => cutNames(of))}\n\n${goodsList(pantry)}`

// ---------------------------------------------------------------------------
// The answer into a recipe
// ---------------------------------------------------------------------------

/** The ingredients no step names; seasoning is let be. What the dish is eaten with is named by the step the program adds. */
export function unnamed(recipe: Recipe, method: Method, data: StepData): string[] {
  const rows = cookRows(recipe, undefined, recipe.servings, { pantry: [...data.pantry], shelves: [...data.shelves] })
  // A marinade or a sauce of its own has its own steps.
  const beside = [recipe.marinade && MARINADE_SECTION, recipe.sauce && SAUCE_SECTION]
  const seen = new Set(plannedSteps(recipe, method, data).flatMap((s) => (s.side ? rows.filter((r) => r.name === s.side) : stepNeeds({ ...s, part: null, partName: null }, rows, recipe.language))))
  return [...new Set(rows.filter((r) => !seen.has(r) && r.section !== SERVING_SECTION && !beside.includes(r.section ?? null) && !tongueOf(recipe.language ?? 'sv').seasoning.test(r.name)).map((r) => r.name))]
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const today = () => new Date().toISOString().slice(0, 10)

const stepOf = ({ text, minutes, waits, busy, cooksSide }: WrittenStep): Step =>
  minutes === null && !waits && !busy && !cooksSide
    ? text
    : { text, ...(minutes === null ? {} : { min: Math.max(0, minutes) }), ...(busy ? { hot: true } : {}), ...(waits ? { wait: true } : {}), ...(cooksSide ? { cooks: true } : {}) }

/** What was wrong with the answer, in words the AI is sent back; `recipe` is null when it cannot be counted. */
export type Built = { recipe: Recipe | null; problems: string[]; notes: string[] }

/** `change`: it is one of the bank's own recipes that is changed, not a new one (change.ts). */
export function build(w: Written, data: StepData, band: Band | null, id: string, origin: Recipe['origin'], change?: Change): Built {
  const problems: string[] = []
  const pantry = data.pantry
  const spoken = change ? (change.recipe.language ?? 'sv') : language(), tongue = tongueOf(spoken)
  const rows: Ingredient[] = []
  for (const row of w.rows) {
    const own = change?.same(row)
    if (own) {
      rows.push(own)
      continue
    }
    const entry = pantry.find((p) => p.id === row.id)
    if (!entry) {
      problems.push(`Varan "${row.id}" finns inte i listan.`)
      continue
    }
    if (!(row.quantity > 0)) {
      problems.push(`${entry.id}: mängden måste vara större än noll.`)
      continue
    }
    try {
      rows.push(pricedRow(entry, row.quantity, row.unit, row.part.trim() || undefined, pantry, row.beefPercent ?? 50))
    } catch {
      problems.push(`${entry.id} kan inte mätas i "${row.unit}", bara i ${entry.units.join(', ')}.`)
    }
  }
  if (w.missing.length > 0 && w.rows.length === 0) problems.push('Inga rader.')
  // What there is no vara for, and none was found of (goods.ts), is in the recipe all the same (2026-12-31, the user: the truffle oil was only in the steps).
  for (const m of w.missing) {
    if (!m.name.trim()) continue
    const own = change?.same({ part: m.part, id: '', quantity: m.quantity, unit: m.unit, beefPercent: null }, m.name)
    if (own) rows.push(own)
    else if (m.quantity > 0) rows.push(freeRow({ name: m.name.trim(), quantity: m.quantity, unit: m.unit }, m.part.trim() || undefined))
    else problems.push(`${m.name}: mängden måste vara större än noll.`)
  }
  if (problems.length > 0 || rows.length === 0) return { recipe: null, problems, notes: [] }

  // Rows without a heading first, each heading once, and what it is eaten with last.
  const order = [...new Set(rows.map((r) => r.section))].filter((s) => s !== undefined && s !== SERVING_SECTION)
  const place = (s: string | undefined) => (s === undefined ? -1 : s === SERVING_SECTION ? order.length : order.indexOf(s))
  let ingredients = rows.map((r, i) => ({ r, i })).sort((a, b) => place(a.r.section) - place(b.r.section) || a.i - b.i).map(({ r }) => r)

  const servings = Math.max(1, w.servings)
  let recipe: Recipe
  try {
    recipe = RecipeSchema.parse({
      schemaVersion: SCHEMA_VERSION, id, ...(spoken === 'sv' ? {} : { language: spoken }), title: w.title, description: w.description, servings,
      ...(w.kind === 'bak' ? { makes: w.makes ?? 'st' } : {}),
      prepMinutes: Math.max(0, w.prepMinutes), cookMinutes: Math.max(0, w.cookMinutes),
      tags: w.tags.map((t) => t.toLowerCase()), cuisine: (spoken === 'sv' ? w.cuisine.trim() : capital(w.cuisine.trim())) || null, image: null, origin, ingredients,
      steps: w.steps.map(stepOf),
      ...(w.airfryerSteps.length > 0 ? { airfryerSteps: w.airfryerSteps.map(stepOf) } : {}),
      notes: w.notes, nutrition: deriveNutrition(ingredients, servings),
      meta: { createdAt: today(), updatedAt: today(), source: 'programmet' },
    })
  } catch (error) {
    return { recipe: null, problems: [`Receptet följer inte formatet: ${(error as Error).message.slice(0, 300)}`], notes: [] }
  }

  if (change) {
    recipe = change.dress(recipe)
    ingredients = recipe.ingredients
  }

  // The choices that hold go into the recipe; the others are sent back, and left out if they are never mended.
  const choices: Choice[] = []
  const allText = [...w.steps, ...w.airfryerSteps].map((s) => s.text)
  for (const c of w.choices) {
    const wrong = (why: string) => void problems.push(`Valet "${c.used}": ${why}`)
    const part = c.part.trim(), word = c.word.trim(), otherWord = c.otherWord.trim()
    const row = w.rows.find((r) => r.id === c.used && r.part.trim() === part)
    const free = w.missing.find((m) => m.name.trim().toLowerCase() === c.used.trim().toLowerCase() && m.part.trim() === part)
    const other = pantry.find((p) => p.id === c.other.id)
    if (!row && !free) { wrong(`det finns ingen sådan rad under "${part}", varken i rows eller missing.`); continue }
    if (c.other.id && !other) { wrong(`varan "${c.other.id}" finns inte i listan.`); continue }
    if (!other && !c.other.name.trim()) { wrong('other har varken id eller namn.'); continue }
    if (!(c.other.quantity > 0)) { wrong('mängden för other måste vara större än noll.'); continue }
    if (other && !other.units.includes(c.other.unit)) { wrong(`${other.id} kan inte mätas i "${c.other.unit}", bara i ${other.units.join(', ')}.`); continue }
    if (!word || !otherWord) { wrong('word och otherWord måste båda ha ett ord.'); continue }
    if (!allText.some((t) => says(t, word))) { wrong(`inget steg har ordet "${word}". Skriv varan så i stegen.`); continue }
    if (word.toLowerCase() !== otherWord.toLowerCase() && allText.some((t) => says(t, otherWord))) { wrong(`"${otherWord}" står redan i stegen. Skriv bara "${word}" där, eller välj ett annat ord.`); continue }
    if (choices.some((o) => o.options.some((x) => x.word.toLowerCase() === word.toLowerCase()))) { wrong(`ett annat val har också ordet "${word}".`); continue }
    const used: Option = row
      ? { pantryId: row.id, name: pantry.find((p) => p.id === row.id)!.name, quantity: row.quantity, unit: row.unit, word }
      : { pantryId: null, name: capital(free!.name.trim()), quantity: free!.quantity, unit: free!.unit, word }
    const instead: Option = { pantryId: other?.id ?? null, name: other?.name ?? capital(c.other.name.trim()), quantity: c.other.quantity, unit: c.other.unit, word: otherWord }
    const choice: Choice = c.originalIs === 'used' ? { part, now: 0, options: [used, instead] } : { part, now: 1, options: [instead, used] }
    const tried = { ...recipe, choices: [choice] }
    if (rowOf(tried, choice, pantry) < 0) { wrong('raden hittas inte i receptet.'); continue }
    const swapped = choose(tried, 0, 1 - choice.now, pantry)
    const before = unnamed(recipe, 'ugn', data)
    const lost = unnamed(swapped, 'ugn', data).filter((name) => !before.includes(name))
    if (lost.length > 0) { wrong(`med "${otherWord}" i stegen känns ${lost.join(', ')} inte igen. Välj ett otherWord som liknar varans namn.`); continue }
    choices.push(choice)
  }
  if (choices.length > 0) recipe = { ...recipe, choices }
  for (const m of w.missing) if (m.heavy && m.name.trim()) problems.push(`"${m.name}" finns inte att hämta, och utan den blir kalorierna fel. Ta det närmaste i listan i stället, och skriv det i swapped.`)

  const base = ingredients.find((r) => isServingBase(r, pantry, data.shelves))
  const all = [...w.steps, ...w.airfryerSteps]
  if (ingredients.some((r) => r.section === SERVING_SECTION) && !w.steps.some((s) => /\{(bas|Bas|på bas|med bas)\}/.test(s.text)))
    problems.push(`Det finns rader under ${SERVING_SECTION}, men inget steg har {bas}, {med bas} eller {på bas}.`)
  for (const s of all) {
    if (base && !s.cooksSide && tongue.cooksBase.test(s.text)) problems.push(`Programmet lägger själv in att det rätten äts med kokas. Ta bort det ur steget "${s.text}"`)
    if (tongue.twice.test(s.text)) problems.push(`Det rätten äts med står dubbelt i steget "${s.text}". {med bas} blir "med potatisen" av sig själv.`)
    if (s.waits && s.minutes !== null && !tongue.timed.test(s.text)) problems.push(`Det står ingen tid i steget "${s.text}". Skriv den i texten.`)
    for (const { re, why, like } of tongue.agrees) if (re.test(s.text)) problems.push(`${why} i steget "${s.text}". Skriv om det, till exempel "${like}".`)
    const counted = tongue.counted.exec(s.text)
    if (w.kind === 'mat' && counted) problems.push(`"${counted[0]}" beror på antalet portioner. Skriv om steget "${s.text}"`)
  }
  if (!meatRow(ingredients) && all.some((s) => /\{(kött|Kött|den|skär|grad|ugnstid|airtid|stektid|sjudtid)\}/.test(s.text)))
    problems.push('Inget av styckena finns i receptet, så {kött}, {grad} och tiderna inom klammer går inte att använda. Skriv namnet, tiden och graderna.')
  const forgotten = { ugn: unnamed(recipe, 'ugn', data), airfryer: recipe.airfryerSteps ? unnamed(recipe, 'airfryer', data) : [] }
  if (forgotten.ugn.length > 0) problems.push(`Stegen nämner inte ${forgotten.ugn.join(', ')}. Skriv in var det används, eller ta bort raden om det inte behövs.`)
  const only = forgotten.airfryer.filter((name) => !forgotten.ugn.includes(name))
  if (only.length > 0) problems.push(`airfryerSteps nämner inte ${only.join(', ')}. Listan ska vara hel, med allt från början.`)
  const steps = checkSteps(recipe, data)
  problems.push(...steps.problems)

  const kcal = recipe.nutrition.perServing.kcal
  if ((change || w.kind === 'mat') && band && (kcal < band.min || kcal > band.max)) {
    const heavy = [...ingredients].sort((a, b) => b.computed.kcal - a.computed.kcal).slice(0, 7)
    problems.push(
      `Det blir ${Math.round(kcal)} kcal per portion och ska vara ${band.min}–${band.max}. Per portion: ${heavy.map((r) => `${r.name} ${Math.round(r.computed.kcal / servings)}`).join(', ')}. Ändra mängderna så att det hamnar innanför.`,
    )
  }
  return { recipe, problems: change ? [...change.own(problems), ...change.faults(w, recipe)] : problems, notes: steps.notes }
}

// ---------------------------------------------------------------------------
// The question
// ---------------------------------------------------------------------------

export type Turn = { dollars: number; seconds: number; usage: import('../../src/aiModels.ts').AiUsage; problems: string[] }
/** `data`: the bank as the recipe was built on it, with what was fetched. */
export type Result = Built & { written: Written; data: StepData; turns: Turn[] }

const TURNS = 3

/** What it is asked: the original, and what the user has said about it. */
function question({ text, pictures = [] }: Original, baked: boolean | undefined, wish: string): string | Block[] {
  const said = [
    ...(pictures.length > 0 ? ['Originalreceptet står på bilderna. Läs av det noga, också mängderna.'] : []),
    ...(baked === undefined ? [] : [
      `Användaren har valt att det här är ${baked ? 'bakning eller en efterrätt, så kind är "bak"' : 'mat, så kind är "mat"'}.`,
      'Finns det inget recept i det du får, svarar du med tom title och inga rader. Det som inte hör till receptet, som reklam och kommentarer, bryr du dig inte om. ' + tongueOf().translate,
    ]),
    ...(wish ? [`Användarens önskemål, som går före originalet: ${wish}`] : []),
    ...(text ? [`Originalreceptet:\n\n${text}`] : []),
  ].join('\n\n')
  if (pictures.length === 0) return said
  return [...pictures.map((p) => ({ type: 'image', source: { type: 'base64', media_type: p.type, data: p.data } })), { type: 'text', text: said }]
}

export async function readRecipe(
  purse: Purse,
  { original, baked, wish = '', data: bank, band, id, origin, model, effort, goods, change }: { original: Original; baked?: boolean; wish?: string; data: StepData; band: Band | null; id: string; origin: Recipe['origin']; model: string; effort: Effort; goods?: Goods; change?: Change },
): Promise<Result> {
  const of = change ? (change.recipe.language ?? 'sv') : language()
  const fixed = fixedText(bank.pantry, band, of), schema = schemaFor(tongueOf(of).units)
  const messages: Message[] = [{ role: 'user', content: change ? change.question() : question(original, baked, wish) }]
  const turns: Turn[] = []
  let best: Result | null = null
  for (let turn = 0; turn < TURNS; turn++) {
    const answer = await ask(purse, { model, effort, fixed, messages, schema, maxTokens: 48_000 })
    const said = answer.json as Written
    const kind: Written = baked === undefined ? said : { ...said, kind: baked ? 'bak' : 'mat', makes: baked ? said.makes : null }
    const asked: Written = change ? { ...kind, swapped: [], choices: [] } : kind
    const { written, data, told } = goods ? await goods.fill(asked) : { written: asked, data: bank, told: '' }
    const built = build(written, data, change ? change.goal : band, id, origin, change)
    turns.push({ dollars: answer.dollars, seconds: answer.seconds, usage: answer.usage, problems: built.problems })
    const now: Result = { ...built, written, data, turns }
    if (!best || (built.recipe && (!best.recipe || built.problems.length <= best.problems.length))) best = now
    if (built.problems.length === 0) break
    messages.push({ role: 'assistant', content: answer.content }, { role: 'user', content: `Programmet har kontrollerat receptet och hittat det här:\n${built.problems.map((p) => `- ${p}`).join('\n')}\n${told}\n\nRätta det, låt resten vara som det var och svara med hela receptet igen.` })
  }
  return best!
}
