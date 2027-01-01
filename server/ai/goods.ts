/**
 * What a recipe needs and the bank lacks, fetched (2026-12-31, the user): the program looks in the order we always
 * have, the country's food table for what is raw, its shops for what comes in a packet, USDA last and only with a key. The AI
 * says which hit is the right one and what a piece or a decilitre weighs; the calories are always the source's own.
 * Nothing is saved before the recipe is.
 */
import { findKey } from '../../scripts/lib/env.ts'
import { keepShelfAisle } from '../../scripts/lib/katalog.ts'
import { loadPantry, savePantryEntry, slugifySwedish } from '../../scripts/lib/pantry.ts'
import * as slv from '../../scripts/lib/slv.ts'
import * as usda from '../../scripts/lib/usda.ts'
import type { AddedGoods } from '../../src/aiJobs.ts'
import { shelfFor } from '../../src/placing.ts'
import { plain } from '../../src/rough.ts'
import { say } from '../../src/language.ts'
import { reserveHere, shopsHere, tableNamed, type Shop } from '../../src/shops.ts'
import { SCHEMA_VERSION, type Nutrients, type PantryIngredient, type Recipe } from '../../src/schema.ts'
import { overridesFor, resolveGrams, tableDensity } from '../../src/units.ts'
import type { StepData } from '../stepCheck.ts'
import { foodEntry, foodName, searchFoods, tableHere } from '../foodTable.ts'
import { searchTable } from '../propose.ts'
import { hitsIn, isClosed, keepPicture, productIn } from '../shops.ts'
import { AiError, ask, type Effort, type Purse } from './client.ts'
import type { Written } from './recipe.ts'
import { told, tongueOf } from './tongue.ts'

type Missing = Written['missing'][number]
/** The country's food table and shops go by their names; what they are is src/shops.ts and server/foodTable.ts. */
type Source = 'tabellen' | 'USDA' | Shop
type Hit = { source: Source; code: string; text: string }
type Pick = { nr: number; picks: number[]; name: string; aliases: string[]; shelf: string; units: string[]; pieceGrams: number | null; dlGrams: number | null }

/** A picture of its own, still to be fetched when the vara is saved. */
type Fetched = { entry: PantryIngredient; picture: string | null }

/** The shops that still answer, and the reserve where none does. */
const openShops = (): Shop[] => {
  const open = shopsHere().filter((s) => !isClosed(s)), reserve = reserveHere()
  return open.length === 0 && reserve && !isClosed(reserve) ? [reserve] : open
}
/** Where each kind is looked for, and in what order: the next places only when none of the first had it. */
const order = (kind: Missing['kind']): (readonly Source[])[] =>
  kind === 'råvara' ? [['tabellen'], openShops(), ['USDA']]
  : kind === 'förpackat' ? [openShops(), ['tabellen', 'USDA']]
  // The shops say nothing of what is in a jar of spice.
  : [['tabellen', 'USDA']]
/** More than this is no recipe that lacks a vara, but one read wrong; and the shops are asked slowly. A new bank lacks them all. */
const most = ({ pantry }: StepData) => (pantry.length < 200 ? 30 : 8)
const HITS = 8

async function search(source: Source, m: Missing): Promise<Hit[]> {
  try {
    if (source === 'tabellen' && tableHere()) {
      const foods = [...(await searchFoods(m.search, HITS)), ...(m.wider.trim() ? await searchFoods(m.wider, HITS) : [])]
      return [...new Map(foods.map((f) => [f.id, { source, code: String(f.id), text: f.name }] as const)).values()]
    }
    if (source === 'tabellen') {
      const foods = [...(await searchTable(m.search)).slice(0, HITS), ...(m.wider.trim() ? await searchTable(m.wider) : [])]
      return [...new Map(foods.flatMap((f) => ('slv' in f.from ? [[f.from.slv, { source, code: String(f.from.slv), text: f.name }] as const] : []))).values()]
    }
    if (source === 'USDA') {
      if (!findKey('USDA_API_KEY') || !m.english.trim()) return []
      return (await usda.searchFoods(m.english, { pageSize: HITS })).map((f) => ({ source, code: String(f.fdcId), text: `${f.description}, ${Math.round(f.kcal ?? 0)} kcal` }))
    }
    if (isClosed(source)) return []
    const hits = (await hitsIn(source, m.search)).map(({ code, name, detail }) => ({ source, code, text: [name, detail].filter(Boolean).join(', ') }))
    return hits.filter((h) => !tongueOf().never.test(h.text)).slice(0, HITS)
  } catch {
    // One source out of reach: the next is asked, and at worst the row counts nothing.
    return []
  }
}

const RULES = `Ett recept behöver varor som inte finns i en svensk receptbank. För varje vara har programmet sökt och fått träffar. Du säger vilken träff som är varan, och beskriver den.

- picks: numren på de träffar som är just den varan, den bästa först, högst tre. Är ingen träff den varan svarar du med en tom lista. En träff som bara innehåller varan, är smaksatt med den eller liknar den är inte varan: tryffelchips är inte tryffelolja, och "Soppa sparris" är inte sparris.
- Finns varan bara under ett vidare namn hos Livsmedelsverket, och har ungefär samma kalorier, går det bra: vitt vin för champagne. Det gäller inte när smaken är hela varan, som en krydda, och aldrig något som står i ett annat slags träffar.
- Träffar från Willys går före dem från Citygross, och svenska före USDA.
- Av flera som stämmer: den vanligaste sorten, helst Garant, i vanlig storlek. För en råvara den råa (rå, färsk, torr), inte den kokta eller stekta. Aldrig glutenfritt, ekologiskt eller en imitation.
- name: vad varan heter på svenska, kort, i ental och utan märke, som den kallas i receptet: "Tryffelolja", "Rosenvatten". En färsk ört heter "Färsk …".
- aliases: högst tre andra svenska ord man söker den med, eller inga.
- shelf: id för den kategori där varan hör hemma, ur listan längst ner.
- units: enheterna man mäter den i när man lagar mat, den vanligaste först.
- pieceGrams: vad en vägd styck ungefär väger, det man äter, om den räknas i st. För vitlök, som räknas i klyfta: vad en klyfta väger. Annars null.
- dlGrams: vad en deciliter ungefär väger, om den mäts i dl, msk, tsk eller krm. Annars null.`

const object = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const picksFor = (units: readonly string[]) => object({
  varor: { type: 'array', items: object({
    nr: { type: 'integer' }, picks: { type: 'array', items: { type: 'integer' } }, name: { type: 'string' },
    aliases: { type: 'array', items: { type: 'string' } }, shelf: { type: 'string' },
    units: { type: 'array', items: { type: 'string', enum: [...units] } },
    pieceGrams: { type: ['number', 'null'] }, dlGrams: { type: ['number', 'null'] },
  }) },
})

type Label = { id: number; type: PantryIngredient['fdcDataType']; description: string; per100g: Nutrients; portions: PantryIngredient['portions']; note: string; picture: string | null }

async function read(hit: Hit, pick: Pick): Promise<Label> {
  const density = tableDensity(pick.name) ? null : pick.dlGrams && pick.dlGrams / 100
  const options = { density, nameHint: pick.name }
  if (hit.source === 'tabellen' && tableHere()) {
    const f = await foodEntry(Number(hit.code), foodName(hit.text))
    return { id: f.fdcId, type: f.fdcDataType, description: f.fdcDescription, per100g: f.per100g, portions: [], note: '', picture: null }
  }
  if (hit.source === 'tabellen') {
    const f = await slv.getFood(Number(hit.code))
    return { id: f.nummer, type: slv.SLV_DATA_TYPE, description: f.namn, per100g: f.per100g, portions: [], note: '', picture: null }
  }
  if (hit.source === 'USDA') {
    const f = await usda.getFood(Number(hit.code))
    return { id: f.fdcId, type: f.dataType, description: f.description, per100g: f.per100g, portions: f.portions, note: '', picture: null }
  }
  const p = await productIn({ shop: hit.source, code: hit.code }, options)
  return { id: p.fdcId, type: p.fdcDataType, description: p.fdcDescription, per100g: p.per100g, portions: [], note: p.note, picture: p.picture }
}

/** Whether `unit` can be weighed for it. */
function weighs(entry: PantryIngredient, unit: string): boolean {
  try {
    return resolveGrams(1, unit, entry.name, entry.portions, overridesFor(entry)).grams > 0
  } catch {
    return false
  }
}

/** In the recipe's measure, or in grams where the vara is not measured so. */
const measured = (entry: PantryIngredient, { quantity, unit }: Missing): { quantity: number; unit: string } =>
  entry.units.includes(unit) ? { quantity, unit } : { quantity: Math.max(1, Math.round(resolveGrams(quantity, unit, entry.name, entry.portions, overridesFor(entry)).grams)), unit: 'g' }

const positive = (n: number | null, most: number): number | null => (n !== null && n > 0 && n <= most ? n : null)
const today = () => new Date().toISOString().slice(0, 10)

/** The vara as it will be saved, or null when it cannot be measured the way the recipe does. */
function entryOf(m: Missing, pick: Pick, label: Label, { pantry, shelves }: StepData): PantryIngredient | null {
  const name = pick.name.trim().slice(0, 80) || m.name
  const shelf = shelves.find((s) => s.id === pick.shelf)?.id ?? shelfFor({ name, category: 'skafferi' }, shelves)
  // What the others there are said to be.
  const kinds = new Map<string, number>()
  for (const p of pantry) if (shelf && p.shelf === shelf) kinds.set(p.category, (kinds.get(p.category) ?? 0) + 1)
  const category = [...kinds].sort((a, b) => b[1] - a[1])[0]?.[0] ?? shelves.find((s) => s.id === shelf)?.ingredient?.category ?? 'skafferi'
  const base = slugifySwedish(name) || 'ny-vara'
  let id = base
  for (let n = 2; pantry.some((p) => p.id === id); n++) id = `${base}-${n}`
  const known = tableDensity(name)
  const piece = positive(pick.pieceGrams, 5000), dl = positive(pick.dlGrams, 300)
  const entry: PantryIngredient = {
    schemaVersion: SCHEMA_VERSION, id, name,
    aliases: pick.aliases.map((a) => a.trim()).filter((a) => a && plain(a) !== plain(name)).slice(0, 3),
    category, ...(shelf ? { shelf } : {}),
    fdcId: label.id, fdcDataType: label.type, fdcDescription: label.description, per100g: label.per100g, portions: label.portions,
    units: ['g'], defaultQuantity: 1,
    pieceGrams: piece, pieceGramsNote: piece ? say('Uppskattat av AI:n, ej kontrollerat.') : '',
    density: null, densityNote: '', image: null, fetched: true,
    notes: [say('Hämtad automatiskt när ett recept lades till med AI, ej kontrollerad.'), label.note].filter(Boolean).join(' '),
    resolvedAt: today(),
  }
  if (!weighs(entry, 'ml')) {
    const density = known?.density ?? (dl && dl / 100)
    if (density) Object.assign(entry, { density, densityNote: known ? say('Täthetstabellen ("{0}").', known.key) : say('Uppskattat av AI:n, ej kontrollerat.') })
  }
  if (!weighs(entry, m.unit)) return null
  const units = [...new Set([...pick.units, m.unit, 'g'])].filter((u) => weighs(entry, u))
  return { ...entry, units, defaultQuantity: units[0] === 'g' ? 100 : 1 }
}

/** The one in the bank that is called just that: the AI has the list, but may miss a line. */
const byName = (pantry: readonly PantryIngredient[], name: string, unit: string) =>
  pantry.find((p) => !p.unlisted && [p.name, ...p.aliases].some((n) => plain(n) === plain(name)) && weighs(p, unit))

const keyOf = (m: { name: string }) => plain(m.name)

export class Goods {
  /** By the name the recipe has for it; null was looked for in vain, and is not looked for again. */
  private readonly found = new Map<string, PantryIngredient | null>()
  private readonly fetched: Fetched[] = []
  constructor(
    /** Those of the country's that are not saved yet (withGoods): the ones that come to be used are. */
    private readonly offered: readonly PantryIngredient[],
    private readonly purse: Purse,
    private readonly model: string,
    private readonly effort: Effort,
    private data: StepData,
    /** Told what is being looked for, and with nothing when that is done. */
    private readonly looking: (names: string[]) => void,
    /** Known to be in no source, or let be as they are. */
    leave: readonly string[] = [],
  ) {
    for (const name of leave) this.found.set(keyOf({ name }), null)
  }

  /** The answer with what could be fetched in place of what was missing, and the bank with it in. */
  async fill(written: Written): Promise<{ written: Written; data: StepData; told: string }> {
    const lacks = written.missing.filter((m) => m.name.trim() && m.quantity > 0)
    const fresh = [...new Map(lacks.filter((m) => !this.found.has(keyOf(m))).map((m) => [keyOf(m), m])).values()].slice(0, most(this.data))
    const unknown = fresh.filter((m) => {
      const here = byName(this.data.pantry, m.name, m.unit)
      if (here) this.found.set(keyOf(m), here)
      return !here
    })
    if (unknown.length > 0) {
      this.looking(unknown.map((m) => m.name.trim()))
      try {
        await this.look(unknown)
      } catch (error) {
        // The limit, or no answer: the recipe is paid for, and does without them.
        if (!(error instanceof AiError)) throw error
      }
      for (const m of unknown) if (!this.found.has(keyOf(m))) this.found.set(keyOf(m), null)
      this.looking([])
    }
    const got = lacks.flatMap((m) => {
      const entry = this.found.get(keyOf(m))
      return entry && weighs(entry, m.unit) ? [{ m, entry }] : []
    })
    if (got.length === 0) return { written, data: this.data, told: '' }
    const idOf = (name: string, part: string) => got.find(({ m }) => plain(m.name) === plain(name) && m.part.trim() === part.trim())?.entry.id
    const told = got.map(({ m, entry }) => `- "${m.name}" finns nu bland varorna: ${entry.id}|${entry.name}|${Math.round(entry.per100g.kcal)} kcal per 100 g|${entry.units.join(' ')}. Ha den i rows, inte i missing, och nämn den i stegen som förut.`).join('\n')
    return {
      written: {
        ...written,
        rows: [...written.rows, ...got.map(({ m, entry }) => ({ part: m.part, id: entry.id, ...measured(entry, m), beefPercent: null }))],
        missing: written.missing.filter((m) => !got.some((g) => g.m === m)),
        // The original's own can be had after all: nothing to choose.
        choices: written.choices.filter((c) => c.originalIs !== 'used' || !idOf(c.used, c.part)).map((c) => ({ ...c, used: written.rows.some((r) => r.id === c.used) ? c.used : (idOf(c.used, c.part) ?? c.used) })),
      },
      data: this.data,
      told: `\nProgrammet har också hämtat varor som saknades:\n${told}`,
    }
  }

  private async look(wanted: readonly Missing[]): Promise<void> {
    let left = wanted.map((m) => ({ m, places: order(m.kind) }))
    // One question for all of them; those it finds nothing for are looked for in the next places.
    while (left.length > 0) {
      const asked: { m: Missing; places: (readonly Source[])[]; hits: Hit[] }[] = []
      while (left.length > 0) {
        const now = left.map(({ m, places }) => ({ m, places, sources: places.shift() ?? [], hits: [] as Hit[] }))
        // Beside each other, but one search at a time in each: that is how the shops are asked.
        const bySource = await Promise.all([...new Set(now.flatMap((w) => w.sources))].map(async (source) => {
          const answers = new Map<Missing, Hit[]>()
          for (const { m, sources } of now) if (sources.includes(source)) answers.set(m, await search(source, m))
          return answers
        }))
        for (const w of now) w.hits = bySource.flatMap((answers) => answers.get(w.m) ?? [])
        asked.push(...now.filter((w) => w.hits.length > 0))
        left = now.filter((w) => w.hits.length === 0 && w.places.length > 0)
      }
      if (asked.length === 0) return
      const picks = await this.choose(asked)
      left = []
      for (const [i, { m, places, hits }] of asked.entries()) {
        const entry = await this.take(m, picks.find((p) => p.nr === i + 1), hits)
        if (entry) this.found.set(keyOf(m), entry)
        else if (places.length > 0) left.push({ m, places })
      }
    }
  }

  private async choose(asked: readonly { m: Missing; hits: Hit[] }[]): Promise<Pick[]> {
    const said = asked.map(({ m, hits }, i) => `Vara ${i + 1}: ${m.name} (${m.quantity} ${m.unit})\n${hits.map((h, n) => `  ${n + 1}. ${h.source === 'tabellen' ? tableNamed() : h.source}: ${h.text}`).join('\n')}`).join('\n\n')
    const shelves = this.data.shelves.map((s) => `${s.id}|${s.name}`).join('\n')
    const { json } = await ask(this.purse, { model: this.model, effort: this.effort, fixed: `${told(RULES, tongueOf().picks)}\n\n# Kategorierna\nid|namn\n${shelves}`, messages: [{ role: 'user', content: said }], schema: picksFor(tongueOf().units), maxTokens: 12_000 })
    return (json as { varor: Pick[] }).varor
  }

  private async take(m: Missing, pick: Pick | undefined, hits: readonly Hit[]): Promise<PantryIngredient | null> {
    for (const n of (pick?.picks ?? []).slice(0, 3)) {
      const hit = hits[n - 1]
      if (!hit) continue
      try {
        const label = await read(hit, pick!)
        const saved = this.data.pantry.find((p) => p.fdcId === label.id && p.fdcDataType === label.type)
        if (saved) {
          if (weighs(saved, m.unit)) return saved
          continue
        }
        const entry = entryOf(m, pick!, label, this.data)
        if (!entry) continue
        this.fetched.push({ entry, picture: label.picture })
        this.data = { ...this.data, pantry: [...this.data.pantry, entry] }
        return entry
      } catch {
        if (hit.source !== 'tabellen' && hit.source !== 'USDA' && isClosed(hit.source)) return null
        // No label on it, or none that can be read: the next best.
      }
    }
    return null
  }

  private usedIn(recipe: Recipe): Fetched[] {
    const all = [...this.fetched, ...this.offered.map((entry) => ({ entry, picture: null }))]
    return all.filter(({ entry }) => recipe.ingredients.some((r) => r.fdcId === entry.fdcId && r.fdcDataType === entry.fdcDataType) || (recipe.choices ?? []).some((c) => c.options.some((o) => o.pantryId === entry.id)))
  }

  /** Those the recipe has that are not in the bank yet. */
  newIn = (recipe: Recipe): PantryIngredient[] => this.usedIn(recipe).map((f) => f.entry)

  /** What the recipe came to use is saved, with its own picture where a shop has one. */
  async save(recipe: Recipe): Promise<AddedGoods[]> {
    const out: AddedGoods[] = []
    for (const { entry: found, picture } of this.usedIn(recipe)) {
      // A proposal may have waited while another recipe brought the same one, or another by that name.
      const bank = loadPantry()
      if (bank.some((p) => p.fdcId === found.fdcId && p.fdcDataType === found.fdcDataType)) continue
      const taken = (id: string) => bank.some((p) => p.id === id)
      const entry = taken(found.id) ? { ...found, id: Array.from({ length: 50 }, (_, n) => `${found.id}-${n + 2}`).find((id) => !taken(id))! } : found
      const kind = picture && (await keepPicture(`foto-${entry.shelf ?? 'ovrigt'}-${entry.id}`, picture))
      const saved = savePantryEntry({ ...entry, ...(kind ? { kind } : {}) })
      if (saved.shelf) keepShelfAisle(saved.shelf, saved)
      // An ordinary onion is no news.
      if (this.offered.includes(found)) continue
      out.push({ id: saved.id, name: saved.name, from: [tableNamed(), ...shopsHere(), 'Open Food Facts'].find((s) => s === saved.fdcDataType) ?? 'USDA', kcal: saved.per100g.kcal })
    }
    return out
  }
}
