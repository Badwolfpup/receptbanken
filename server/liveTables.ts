/**
 * The Spanish food table (BEDCA, AESAN) and the Italian (BDA, Istituto Europeo di Oncologia). Both may be used where
 * nothing is sold and the source is named, but not given on: so nothing of them lies in the program, which asks their own
 * sites, for the list of names once and for one food when it is wanted, and keeps the answers in the bank's own cache.
 */
import { NutrientsSchema, type Nutrients } from '../src/schema.ts'
import { asker, kept, plainText } from '../scripts/lib/foodLabel.ts'
import { home } from '../scripts/lib/net.ts'

type Named = { id: number; name: string; kcal: number | null }
const figure = (s: string | undefined): number | null => (s === undefined || s.trim() === '' || !Number.isFinite(Number(s.replace(',', '.'))) ? null : Math.round(Number(s.replace(',', '.')) * 100) / 100)

/** Asked again only after five minutes, when a site has not answered: a recipe has many lines. */
function patient(list: () => Promise<Named[]>): () => Promise<Named[]> {
  let failed = 0
  return async () => {
    if (Date.now() - failed < 5 * 60_000) return []
    try {
      return await list()
    } catch {
      failed = Date.now()
      return []
    }
  }
}

const field = (name: string) => `<atribute name="${name}"/>`
const is = (name: string, value: string) => `<condition><cond1><atribute1 name="${name}"/></cond1><relation type="EQUAL"/><cond3>${value}</cond3></condition>`
const question = (level: 1 | 2, fields: readonly string[], conditions: string, order: string) =>
  `<?xml version="1.0" encoding="utf-8"?><foodquery><type level="${level}"/><selection>${fields.map(field).join('')}</selection>${conditions}<order ordtype="ASC"><atribute3 name="${order}"/></order></foodquery>`
const askBedca = asker('BEDCA', 1500, { headers: { 'Content-Type': 'text/xml', Accept: 'text/xml' }, page: true })
/** Its server says 502 now and then. */
async function bedca(body: string): Promise<string> {
  for (let more = 2; ; more--) {
    try {
      const xml = (await askBedca(`${home('bedca', 'https://www.bedca.net')}/bdpub/procquery.php`, body)) as string
      if (!xml.includes('<food>')) throw new Error('BEDCA: no food in the answer')
      return xml
    } catch (error) {
      if (more === 0) throw error
    }
  }
}
const tag = (xml: string, name: string) => plainText(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml)?.[1] ?? '')

export const bedcaFoods = patient(async () => {
  const xml = (await kept('bedca', 'foods', () => bedca(question(1, ['f_id', 'f_ori_name', 'f_eng_name'], is('f_origen', 'BEDCA'), 'f_ori_name')))) as string
  return [...xml.matchAll(/<food>([\s\S]*?)<\/food>/g)].map(([, food]) => ({ id: Number(tag(food!, 'f_id')) * 10 + 9, name: tag(food!, 'f_ori_name'), kcal: null })).filter((f) => f.name && f.id > 9)
})

export async function bedcaFood(id: number): Promise<Nutrients> {
  const code = String(Math.floor(id / 10))
  const xml = (await kept('bedca', code, () => bedca(question(2, ['f_id', 'f_ori_name', 'c_id', 'c_ori_name', 'best_location', 'v_unit'], is('f_id', code) + is('publico', '1'), 'componentgroup_id')))) as string
  const values = new Map([...xml.matchAll(/<foodvalue>([\s\S]*?)<\/foodvalue>/g)].map(([, v]) => [tag(v!, 'c_id'), { amount: figure(tag(v!, 'best_location')), unit: tag(v!, 'v_unit') }]))
  const of = (component: string) => values.get(component)?.amount ?? null
  const energy = values.get('409')
  return NutrientsSchema.parse({
    // In kilojoules.
    kcal: energy?.amount == null ? null : Math.round((/kj/i.test(energy.unit) ? energy.amount / 4.184 : energy.amount) * 10) / 10,
    protein: of('416') ?? 0, carbs: of('53') ?? 0, fat: of('410') ?? 0, fiber: of('307'), sugar: null, satFat: of('299'), sodium: of('323'),
  })
}

const askBda = asker('BDA', 1500, { headers: { 'Content-Type': 'application/json' } })
const BDA = () => `${home('bda', 'https://bda.ieo.it')}/api/BDA`
/** "POLLO, PETTO, senza pelle" is written "Pollo, petto, senza pelle". */
const spoken = (name: string) => {
  const low = plainText(name).replace(/ ,/g, ',').toLowerCase()
  return low.charAt(0).toUpperCase() + low.slice(1)
}

type BdaFood = { idFood: string; description: string }
export const bdaFoods = patient(async () => {
  const answer = (await kept('bda', 'foods', () => askBda(`${BDA()}/Foods`, JSON.stringify({ language: 0 })))) as { foods?: BdaFood[] }
  return (answer.foods ?? []).map((f) => ({ id: bdaId(f.idFood), name: spoken(f.description), kcal: null }))
})
/** "75_1": the number, which list it is from, and the last figure that says it is a table's food. */
const bdaId = (code: string): number => {
  const [number, list] = code.split('_').map(Number)
  return (number! * 10 + list!) * 10 + 9
}

type BdaValue = { dscomp: string; cnum: string; valore: string }
export async function bdaFood(id: number): Promise<Nutrients> {
  const own = Math.floor(id / 10), code = `${Math.floor(own / 10)}_${own % 10}`
  const answer = (await kept('bda', code, () => askBda(`${BDA()}/FoodComponents`, JSON.stringify({ language: 0, foodId: code })))) as { foodComponents?: { components: BdaValue[] }[] }
  const values = (answer.foodComponents ?? []).flatMap((g) => g.components)
  const of = (name: RegExp, unit = 'g') => figure(values.find((v) => name.test(v.dscomp) && v.cnum === unit)?.valore)
  return NutrientsSchema.parse({
    kcal: of(/^Energia/i, 'kcal'), protein: of(/^Proteine totali/i) ?? 0, carbs: of(/^Carboidrati disponibili/i) ?? 0, fat: of(/^Lipidi totali/i) ?? 0,
    fiber: of(/^Fibra/i), sugar: of(/^Carboidrati solubili/i), satFat: of(/^Acidi grassi saturi totali/i), sodium: of(/^Sodio/i, 'mg'),
  })
}
