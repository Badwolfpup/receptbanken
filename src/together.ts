/**
 * One row for what is on the shopping list twice (2026-12-29, the user): an extra vara a recipe
 * needs too. Does what the user has put there cover it, theirs stands; else the row says what is
 * needed. The recipe's amount is counted into theirs, never laid on top. For the phone and the program.
 */

import { amountToKeep, keptNumber } from './amounts.ts'
import { packIn } from './packs.ts'
import type { CatalogShelf, PantryIngredient, ShoppingExtra } from './schema.ts'
import { isProduct, shelfHas } from './servingBase.ts'
import { formatAmounts, formatBuy, type ShoppingLine } from './shoppingList.ts'
import { MASS_TO_GRAMS, overridesFor, resolveGrams } from './units.ts'

export type Joined = {
  /** The extra varor that are the same thing. */
  extras: ShoppingExtra[]
  /** What the one row says to buy. */
  amount: string
  /** What the recipes need of it. */
  needed: string
  /** The user's own amount will do as it is. */
  enough: boolean
}

type Part = { quantity: number; unit: string }

const ML: Readonly<Record<string, number>> = { ml: 1, krm: 1, tsk: 5, msk: 15, cl: 10, dl: 100, l: 1000, liter: 1000, pint: 568 }
/** What somebody typing in another language writes, as it is kept. */
const TYPED: Readonly<Record<string, string>> = {
  piece: 'st', gram: 'g', gramme: 'g', kilo: 'kg', kilogram: 'kg', litre: 'liter', millilitre: 'ml', tbsp: 'msk', tablespoon: 'msk', tsp: 'tsk', teaspoon: 'tsk',
  clove: 'klyfta', slice: 'skiva', pack: 'paket', packet: 'paket', package: 'paket', can: 'burk', tin: 'burk', jar: 'burk', bag: 'påse', bottle: 'flaska', carton: 'paket', box: 'paket',
  stück: 'st', stk: 'st', gramm: 'g', kilogramm: 'kg', milliliter: 'ml', zentiliter: 'cl', el: 'msk', esslöffel: 'msk', tl: 'tsk', teelöffel: 'tsk', zehe: 'klyfta', zehen: 'klyfta', scheibe: 'skiva', scheiben: 'skiva',
  packung: 'paket', packungen: 'paket', päckchen: 'paket', dose: 'burk', dosen: 'burk', glas: 'burk', gläser: 'burk', beutel: 'påse', tüte: 'påse', tüten: 'påse', flasche: 'flaska', flaschen: 'flaska', becher: 'paket',
  pièce: 'st', gousse: 'klyfta', tranche: 'skiva', paquet: 'paket', boîte: 'burk', conserve: 'burk', bocal: 'burk', bocaux: 'burk', pot: 'burk', sachet: 'påse', bouteille: 'flaska', brique: 'paket', barquette: 'paket',
  unidad: 'st', unidades: 'st', ud: 'st', uds: 'st', pieza: 'st', gramo: 'g', litro: 'liter', diente: 'klyfta', loncha: 'skiva', rebanada: 'skiva', paquete: 'paket', lata: 'burk', bote: 'burk', tarro: 'burk', bolsa: 'påse', botella: 'flaska', brik: 'paket', cartón: 'paket', bandeja: 'paket',
  pezzo: 'st', pezzi: 'st', pz: 'st', grammi: 'g', grammo: 'g', chilo: 'kg', chili: 'kg', litri: 'liter', spicchio: 'klyfta', spicchi: 'klyfta', fetta: 'skiva', fette: 'skiva', pacco: 'paket', pacchi: 'paket', confezione: 'paket', confezioni: 'paket',
  scatola: 'burk', scatole: 'burk', scatoletta: 'burk', scatolette: 'burk', barattolo: 'burk', barattoli: 'burk', vasetto: 'burk', vasetti: 'burk', lattina: 'burk', lattine: 'burk', busta: 'påse', buste: 'påse', sacchetto: 'påse', sacchetti: 'påse', bottiglia: 'flaska', bottiglie: 'flaska',
}
const UNIT: Readonly<Record<string, string>> = { '': 'st', styck: 'st', stycken: 'st', gram: 'g', kilo: 'kg', deciliter: 'dl' }
const PACK = /^(förp|förpackning|förpackningar|paket|pkt|burk|burkar|påse|påsar|flaska|flaskor)$/
/** Nearly enough is enough of what is weighed or poured, as in src/packs.ts. */
const ENOUGH = 0.9
/** "12 st" of what lies several in a pack is twelve of them; "2 st" is two packs. */
const PIECES_FROM = 6

/** "1½ kg", "2 förp. à 5 dl", "1 st + 200 g"; null for what is not an amount ("stor"). `pack` is one of whatever it is sold in. */
function read(text: string, inPacks: boolean, piecesInPack: boolean): Part[] | null {
  const parts: Part[] = []
  for (const piece of text.split('+')) {
    const m = /^([\d.,¼½¾⅓⅔]+(?:\s*[¼½¾⅓⅔])?)\s*(\p{L}*)\.?(?:\s+à\s+(.+))?$/iu.exec(piece.trim())
    const quantity = m && keptNumber(m[1]!)
    if (!m || !quantity) return null
    const word = m[2]!.toLowerCase()
    const unit = UNIT[word] ?? TYPED[word] ?? TYPED[word.replace(/s$/, '')] ?? word
    if (m[3]) {
      const size = packIn(` ${m[3]}`)
      if (!size) return null
      parts.push(size.grams ? { quantity: quantity * size.grams, unit: 'g' } : size.ml ? { quantity: (quantity * size.ml) / 100, unit: 'dl' } : { quantity: quantity * size.pieces!, unit: 'st' })
    } else if (PACK.test(unit)) parts.push({ quantity, unit: inPacks ? 'pack' : 'okänd' })
    else if (unit === 'st') parts.push({ quantity, unit: inPacks && !(piecesInPack && quantity >= PIECES_FROM) ? 'pack' : 'st' })
    else if (unit in MASS_TO_GRAMS) parts.push({ quantity: quantity * MASS_TO_GRAMS[unit]!, unit: 'g' })
    else if (unit === 'skiva' || unit === 'klyfta' || unit in ML) parts.push({ quantity, unit })
    else return null
  }
  return parts
}

/** Do these cover the line? Null when the two cannot be compared (1 st against 400 g köttfärs). */
function covers(have: readonly Part[], line: ShoppingLine, entry: PantryIngredient | undefined): boolean | null {
  const sum = (parts: readonly Part[]) => parts.reduce((total, p) => total + p.quantity, 0)
  const need = line.amounts
  const all = (parts: readonly Part[], test: (unit: string) => boolean) => parts.every((p) => test(p.unit))
  if (all(have, (u) => u === 'pack')) return line.buy ? sum(have) >= line.buy.count : null
  if (line.pieces && all(have, (u) => u === 'st')) return sum(have) >= line.pieces
  const unit = need[0]?.unit
  if (unit && [...have, ...need].every((p) => p.unit === unit)) return sum(have) >= sum(need) * (unit === 'st' ? 1 : ENOUGH)
  const ml = (parts: readonly Part[]) => parts.reduce((total, p) => total + p.quantity * ML[p.unit]!, 0)
  if (all([...have, ...need], (u) => u in ML)) return ml(have) >= ml(need) * ENOUGH
  if (!entry) return null
  const grams = (parts: readonly Part[]) =>
    parts.reduce((total, p) => {
      const [quantity, u] = p.unit in ML ? [(p.quantity * ML[p.unit]!) / 100, 'dl'] : [p.quantity, p.unit]
      return total + resolveGrams(quantity, u, entry.name, entry.portions, overridesFor(entry)).grams
    }, 0)
  try {
    return grams(have) >= grams(need) * ENOUGH
  } catch {
    return null
  }
}

/** The same thing: the saved ingredient, the product it is, any of its shelf ("Mjölk, vilken som helst"), or for what was typed in, the name. */
function isSame(extra: ShoppingExtra, line: ShoppingLine, entry: PantryIngredient | undefined, shelves: readonly CatalogShelf[]): boolean {
  if (extra.pantryId) return extra.pantryId === line.key
  if (extra.code) return entry !== undefined && isProduct(extra.code, entry)
  if (extra.shelf) {
    // Kycklingben are Kyckling too, a category within the other.
    return entry !== undefined && shelves.some((s) => (s.id === extra.shelf || s.partOf === extra.shelf) && shelfHas(s, entry))
  }
  return extra.name.trim().toLowerCase() === line.name.toLowerCase()
}

function join(extras: ShoppingExtra[], line: ShoppingLine, entry: PantryIngredient | undefined): Joined {
  const inPacks = line.buy !== null
  const pieces = line.buy?.size.endsWith(' st') ?? false
  const typed = extras.flatMap((x) => (x.amount ? [x.amount] : []))
  const recipes = formatBuy(line)
  const done = (amount: string, enough: boolean): Joined => ({ extras, amount, needed: formatAmounts(line), enough })
  const have = extras.map((x) => read(x.amount ?? '1 st', inPacks, pieces))
  const parts = have.some((p) => p === null) ? null : have.flatMap((p) => p!)
  const enough = parts && covers(parts, line, entry)
  // No amount said: one of it, or what the recipes need.
  if (typed.length === 0) return done(recipes, enough === true)
  if (enough === null) return done(`${typed.join(' + ')} + ${recipes}`, false)
  if (!enough) return done(recipes, false)
  if (parts!.every((p) => p.unit === 'pack')) {
    const count = parts!.reduce((total, p) => total + p.quantity, 0)
    // The pack's size, unless "4 st" could just as well be four buns.
    if (Number.isInteger(count) && !pieces) return done(`${count} förp. à ${line.buy!.size}`, true)
  }
  if (extras.length === 1) return done(typed[0]!, true)
  const unit = parts![0]!.unit
  return parts!.every((p) => p.unit === unit)
    ? done(`${amountToKeep(parts!.reduce((total, p) => total + p.quantity, 0), unit === 'pack' ? 'st' : unit)}`, true)
    : done(typed.join(' + '), true)
}

/** The recipes' lines still to buy, those also among the extra varor joined with them, and the extras left on their own. */
export function together<L extends ShoppingLine>(
  lines: readonly L[],
  extras: readonly ShoppingExtra[],
  pantry: readonly PantryIngredient[],
  shelves: readonly CatalogShelf[],
): { lines: (L & { joined?: Joined })[]; alone: ShoppingExtra[] } {
  const taken = new Set<string>()
  const out = lines.map((line) => {
    const entry = pantry.find((p) => p.id === line.key)
    const mine = extras.filter((x) => !taken.has(x.id) && isSame(x, line, entry, shelves))
    if (mine.length === 0) return line
    for (const x of mine) taken.add(x.id)
    return { ...line, joined: join(mine, line, entry) }
  })
  return { lines: out, alone: extras.filter((x) => !taken.has(x.id)) }
}
