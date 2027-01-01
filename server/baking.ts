/**
 * Is it baked, or a dessert? Asked of a recipe being added: the site's own word, the title and what is
 * in it, since a pasted recipe for chokladbollar says neither. A guess, shown as a choice the user can change.
 * Swedish and English words are here; the other languages have theirs in src/sprak/kok/.
 */

import type { MakesUnit } from '../src/baking.ts'
import { kitchenOf } from '../src/kitchen.ts'
import { language } from '../src/language.ts'
import { plain } from '../src/rough.ts'
import type { RapiRecipe } from '../scripts/lib/receptapi.ts'

/** Always sweet or always bread. */
const SURELY =
  /chokladboll|kladd|sockerkak|smakak|pepparkak|morotskak|tarta|tartor|muffin|cupcake|brownie|cookie|cheesecake|semla|semlor|lussekatt|lussebull|kanelbull|kardemummabull|\bbullar\b|vetelangd|scones|croissant|wienerbrod|biscotti|marang|mazarin|dammsugare|biskvi|fudge|\bkola\b|kolasnitt|tryffel|tryfflar|\bknack\b|godis|pannacotta|panna cotta|tiramisu|creme brulee|brulee|mousse|sorbet|parfait|smulpaj|crumble|\bglass\b|limpa|limpor|baguette|frallor|focaccia|ciabatta|\bnaan|surdeg|bagel|korvbrod|hamburgerbrod|efterratt|dessert|victoria sandwich|\bsponge\b|\bcakes?\b(?<!fish cakes?)(?<!crab cakes?)|cupcake|flapjack|shortbread|\bbuns?\b|doughnut|donut|meringue|trifle|ice cream|crumble|cobbler|\btarts?\b|sticky toffee|banoffee|cinnamon roll|sourdough|\bloaf\b(?<!meat ?loaf)|pudding(?<!yorkshire pudding)(?<!black pudding)|marshmallow|truffles/
/** Baked when there is sugar or flour enough in it: a potatiskaka is dinner. */
const PERHAPS = /kaka\b|kakor|\bpaj|paj\b|bulla|bulle|bollar|brod\b|brod\s|rutor|\bkex\b|skorpor|munkar|rulltart|vafflor|\bpies?\b|biscuits?|\bbars\b|\brolls?\b|squares|waffles|bread\b/
/** Eaten as a meal, whatever is in it. */
const DISH = /pannkak(?!start)|plattar|fattiga riddare|omelett|\bgrot|pizza|smorgas|macka|toast|med palagg|korv med brod|sas\b|dressing|marinad|chutney|inlagd|sallad|soppa|gryta|gratang|pancake|french toast|omelette?|porridge|oatmeal|sandwich|\bon toast|sauce|dip\b|salad|soup|stew|casserole|curry|cottage pie|shepherd|fish pie|pot pie|\bburger|hot dog|spring rolls/
const MEAT = /kott|kyckling|fisk|korv|biff|fars|skinka|bacon|chicken|beef|pork|\bfish|sausage|\bham\b|turkey|lamb|mince|salmon|tuna|prawn|shrimp|steak/

const SWEET = /socker|sirap|honung|choklad|kakao|sylt|marsipan|mandelmassa|nougat|kondenserad|dulce|\bkola|glass\b|sugar|syrup|honey|chocolate|\bjam\b|marzipan|condensed|caramel|ice cream|molasses|treacle/
const FLOUR = /mjol\b|havregryn|kokosflingor|kokosflakes|kex|flour|\boats|desiccated|shredded coconut|biscuits|crackers/

/** The other languages' words. */
const elsewhere = () => kitchenOf(language())?.baking ?? null

export type Weighed = { name: string; category: string; grams: number }

export function isBaked(r: Pick<RapiRecipe, 'title' | 'category'>, rows: readonly Weighed[]): boolean {
  const title = plain(r.title)
  const { surely, perhaps, dish, meat, sweet: sweets, flour: flours } = elsewhere() ?? { surely: SURELY, perhaps: PERHAPS, dish: DISH, meat: MEAT, sweet: SWEET, flour: FLOUR }
  const sure = surely.test(title)
  if (!sure && (meat.test(title) || dish.test(title))) return false
  if (/farslimpa|smorgastart|med palagg/.test(title)) return false
  if (r.category === 'frukost' || r.category === 'dryck') return false
  if (sure) return true
  if (rows.some((x) => x.category === 'kött' || x.category === 'fisk')) return false
  if (r.category === 'bakning' || r.category === 'efterratt') return true
  const all = rows.reduce((sum, x) => sum + x.grams, 0)
  const share = (what: RegExp) => (all > 0 ? rows.filter((x) => what.test(plain(x.name))).reduce((sum, x) => sum + x.grams, 0) / all : 0)
  const [sweet, flour] = [share(sweets), share(flours)]
  return sweet >= 0.1 || (perhaps.test(title) && (sweet >= 0.05 || flour >= 0.35))
}

const COUNTED = /(\d+)(?:\s*[-–]\s*\d+)?\s*(?:st\s+)?(?:(?:små|stora|lika|jämna|runda)\s+(?:stora\s+)?)?(\p{L}*(?:bollar|bullar|kakor|muffins|cupcakes|frallor|scones|semlor|skorpor|tryfflar|munkar|bitar|rutor|buns|cookies|biscuits|muffins|rolls|balls|scones|doughnuts|pieces|squares|bars|slices))(?!\p{L})/giu

/** How many it makes and of what. `sure` is false when the recipe only says portions of something made in pieces. */
export function makesOf(r: Pick<RapiRecipe, 'title' | 'servings' | 'steps'>): { count: number; unit: MakesUnit; sure: boolean } {
  const title = plain(r.title)
  const words = elsewhere()
  const unit: MakesUnit = words ? (words.pieces.test(title) ? 'st' : words.slices.test(title) ? 'bitar' : 'portioner') : /bollar|boll\b|bullar|bulle|kakor|muffin|cupcake|scones|frallor|fralla|kex|skorpor|tryff|munk|semlor|semla|cookie|baguett|marang|mazarin|biscotti|naan|bagel|croissant|biskvi|dammsugare|lussekatt|korvbrod|hamburgerbrod|\bbuns?\b|\brolls?\b|cookies|biscuits?|doughnut|donut|flapjack|truffles|meringue|waffles/.test(title)
    ? 'st'
    : /kaka|tarta|paj|limpa|brod|brownie|cheesecake|focaccia|rutor|langd|fudge|victoria sandwich|\bsponge\b|\bcake\b|\bpie\b|\btart\b|\bloaf\b|bread\b|squares|\bbars\b|shortbread/.test(title)
      ? 'bitar'
      : 'portioner'
  const servings = r.servings ?? 4
  // "Dela degen i 4 bitar, forma 24 bullar", "cut into 16 squares": the most is what comes out of the oven.
  const said = r.steps
    .flatMap((s) => [...s.text.matchAll(words?.counted ?? COUNTED)].map((m) => ({ count: Number(m[1]), unit: ((words?.cutOut ?? /bitar|rutor|pieces|squares|bars|slices/i).test(m[2]!) ? 'bitar' : 'st') as MakesUnit })))
    .filter((x) => x.count >= 6 && x.count <= 100 && x.count >= servings)
    .sort((a, b) => b.count - a.count)[0]
  if (said && unit !== 'portioner') return { ...said, sure: true }
  return { count: Math.min(100, servings), unit, sure: unit === 'portioner' || servings >= 8 }
}
