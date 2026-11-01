/**
 * Move saved ingredients onto Willys (2026-10-20). One-off, in steps:
 *
 *   npx tsx scripts/migrate-to-willys.ts sok         search Willys for every item below (cached)
 *   npx tsx scripts/migrate-to-willys.ts hyllor [hylla…]  write a small shelf per packaged item from the hits
 *   npx tsx scripts/katalog.ts bygg <hylla>          (for each new shelf — details, packshots, prices)
 *   npx tsx scripts/migrate-to-willys.ts byt [--dry-run]     switch packaged items to their default product
 *   npx tsx scripts/migrate-to-willys.ts bilder [--dry-run]  give produce, meat and spices a Willys picture
 *
 * Two kinds of item, decided per ingredient below:
 *
 * - BYT: packaged goods, where the label differs from the table (ketchup,
 *   pasta, majonnäs). The saved entry keeps its id — drafts and recipes name it
 *   — and becomes the default Willys product: Garant when there is one, as the
 *   user asked, otherwise the best match. The old table record and figure go
 *   into `notes`. Every one gets a shelf (or uses an existing one), so the
 *   product can be changed afterwards with the picker.
 * - BILD: produce, raw meat, fish, eggs, spices. A bag of onions carries the
 *   same generic number as the table, so the numbers stay Livsmedelsverket's;
 *   only the picture becomes a Willys packshot, labelled as an example.
 *
 * Second round (2026-10-22): raw goods whose Willys label turned out to be
 * the product the user buys — mince, chicken, pork fillet, högrev, eggs, lax,
 * hushållsost, frozen berries, coconut milk, lemon juice — moved the same way
 * (`hyllor <hylla…>` builds only the named shelves). Loose produce and spice
 * jars have no label at Willys, so they keep the table's numbers and a picture.
 *
 * All requests go through scripts/lib/willys.ts, which spaces them 2–3 s apart
 * and stops at the first sign of being blocked. Everything is cached, so a
 * stopped run resumes.
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR, IMAGES_DIR, RECIPES_DIR } from './lib/paths.ts'
import { syncDraftFromRecipe } from './lib/draft-sync.ts'
import { piecesInPack, withProduct } from '../src/katalog.ts'
import { impliedDensity, overridesFor, resolveGrams } from '../src/units.ts'
import { INGREDIENT_IMAGE_SUBDIR, loadPantry, savePantryEntry, savePackshot } from './lib/pantry.ts'
import { loadShelf, shelfPath } from './lib/katalog.ts'
import { getListing, numericId, productUrl, searchAll, searchProducts, type WillysHit } from './lib/willys.ts'
import {
  CatalogShelfSchema,
  RecipeSchema,
  deriveNutrition,
  type CatalogProduct,
  type CatalogShelf,
  type PantryIngredient,
  type Recipe,
} from '../src/schema.ts'

const CACHE = join(DATA_DIR, '.cache', 'willys-koppling')
const today = (): string => new Date().toISOString().slice(0, 10)

// ---------------------------------------------------------------------------
// The decisions
// ---------------------------------------------------------------------------

type Byt = {
  /** Saved ingredient ids this shelf replaces; the first is switched to `pick`. */
  ids: string[]
  /** An existing shelf, or a new one to write. */
  shelf: string
  name?: string
  queries?: string[]
  include?: RegExp
  exclude?: [RegExp, string][]
  /** Prefer a default product whose name matches this. */
  prefer?: RegExp
  /** Or name the default outright, when no Garant fits (Willys code). */
  code?: string
  /** How a product from the shelf becomes an ingredient. Defaults to the entry's own units. */
  category?: string
}

const BYT: Byt[] = [
  { ids: ['kikartor'], shelf: 'kikartor', name: 'Kikärtor', queries: ['kikärtor'], include: /kikärt/i,
    exclude: [[/favabön|tonfisk|hummus|snacks|rostade|chips|mjöl|röra|soppa|gryta|pasta/i, 'inte kikärtor att laga med']], prefer: /kokta|burk|tetra/i },
  { ids: ['roda-linser'], shelf: 'roda-linser', name: 'Röda linser', queries: ['röda linser'], include: /röda linser/i,
    exclude: [[/soppa|gryta|pasta|chips|snacks/i, 'färdigrätt eller snacks']] },
  { ids: ['hamburgerdressing'], shelf: 'hamburgerdressing', name: 'Hamburgerdressing', queries: ['hamburgerdressing', 'burgerdressing'],
    include: /(hamburger|burger).*(dressing|sås)|(dressing|sås).*(hamburger|burger)/i,
    exclude: [[/cheddar/i, 'ostdressing']] },
  { ids: ['majonnas'], shelf: 'majonnas', name: 'Majonnäs', queries: ['majonnäs'], include: /majonn/i,
    exclude: [[/räk|sallad|röra|chips|aioli|dressing/i, 'röra eller sås med majonnäs'], [/citron|chili|sriracha|tryffel|korean/i, 'smaksatt majonnäs']] },
  { ids: ['olivolja'], shelf: 'olivolja', name: 'Olivolja', queries: ['olivolja'], include: /olivolja/i,
    exclude: [[/spray|sardin|tonfisk|oliver|chips|makrill|fisk|tomat|kronärtskocka|soltorkad|edamame/i, 'inte olja att hälla'], [/chili|citron|tryffel|raps/i, 'smaksatt eller blandad olja']], prefer: /extra virgin|jungfru/i },
  { ids: ['rapsolja'], shelf: 'rapsolja', name: 'Rapsolja', queries: ['rapsolja'], include: /rapsolja/i,
    exclude: [[/smör|spray|tonfisk|sill|sardin|majonn|chips|fisk/i, 'inte ren rapsolja att hälla']] },
  { ids: ['smor'], shelf: 'smor', name: 'Smör', queries: ['smör', 'normalsaltat smör'], include: /\bsmör\b/i,
    exclude: [[/chips|raps|flora|med smör|smörgås|smördeg|jordnöt|nöt|kak|kex|choklad|popcorn|kyckling|sås|kringla|bulle|croissant|pommes|fisk|godis|karamell|skorpor|bröd|räk|vitlök|örter|krydd|ghee|margarin|bregott|flytande|smörbar|matlagning|bakning|blandning|lätt|svamp|sockerkaka|majs|kanel|tryffel|jordgubb|cookies|toffee|shortbread|pastej/i, 'inte rent smör']],
    prefer: /normalsaltat/i },
  { ids: ['tonfisk-i-vatten'], shelf: 'tonfisk', name: 'Tonfisk', queries: ['tonfisk'], include: /tonfisk/i,
    exclude: [[/tramezzini|steaks|bönor|linser|olja|sås|tomat|sallad|pizza|katt|hund|chili|curry|röra|bitar i|pastej|majonn|citron|pasta/i, 'tonfisk i olja eller sås, eller djurmat']], prefer: /vatten|lake/i },
  { ids: ['krossade-tomater'], shelf: 'krossade-tomater', name: 'Krossade tomater', queries: ['krossade tomater'], include: /krossad/i,
    exclude: [[/soppa|pasta|pizza/i, 'färdig sås']], prefer: /^krossade tomater$/i },
  { ids: ['majs'], shelf: 'majs', name: 'Majs', queries: ['majskorn', 'majs burk'], include: /\bmajs/i,
    exclude: [[/pasta|månader|risotto|couscous|bröd|välling|krokar|snack|smoothie|rostad|tonfisk|ärter|förkokt|majskakor|stärkelse|chips|popcorn|kolv|mjöl|olja|kyckling|tortilla|flingor|corn|taco|polenta|nudlar|snacks|gryn|bitar|krisp|puffar|baby|sallad|mix|wok|grönsaker/i, 'inte majskorn']], prefer: /^majs$/i },
  { ids: ['fetaost'], shelf: 'feta', name: 'Fetaost', queries: ['fetaost', 'feta'], include: /feta/i,
    exclude: [[/crème fraiche|röra|paj|burgare|lax|sallad|chips|oliver|piroger|spenat|pizza|börek|burek/i, 'rätt med feta']] },
  { ids: ['graddfil'], shelf: 'graddfil', name: 'Gräddfil', queries: ['gräddfil'], include: /gräddfil/i,
    exclude: [[/dipp|dip|röra|chips|krydd|linskaka|grytfriterad|riskakor/i, 'dipp, snacks eller kryddmix']] },
  { ids: ['grekisk-yoghurt'], shelf: 'yoghurt', code: '101599654_ST' },
  { ids: ['hamburgerost'], shelf: 'hamburgerost', name: 'Hamburgerost', queries: ['hamburgerost', 'cheddar skivor'],
    include: /hamburgerost|burger.*(cheese|cheddar|slices)|burgers slices|cheddar skivad/i,
    exclude: [[/vegansk|flavour|dressing|dip|burgar|chips/i, 'inte ostskivor']] },
  { ids: ['keso'], shelf: 'keso', name: 'Keso', queries: ['keso', 'cottage cheese'], include: /keso|cottage/i,
    exclude: [[/kusar|bröd|paj|pannkak/i, 'bröd eller rätt med keso'], [/vanilj|ananas|cashew/i, 'smaksatt']] },
  { ids: ['parmesan'], shelf: 'ost', prefer: /parmigiano reggiano 12/i },
  { ids: ['jordnotter'], shelf: 'jordnotter', name: 'Jordnötter', queries: ['jordnötter'], include: /jordnöt/i,
    exclude: [[/cashew|skal|smör|choklad|kex|olja|sås|bar|godis|ringar|chips|curls|mix|bågar|crunch|kakor|puffar|toffee|dragerade|chili|sweet/i, 'snacks eller produkt med jordnötter']], prefer: /naturell|osaltade|rostade/i },
  { ids: ['mandel'], shelf: 'mandel', name: 'Mandel', queries: ['mandel'], include: /mandel/i,
    exclude: [[/tårta|cake|arom|cantuccini|cone|caramel|kubb|oliver|choklad|mjöl|dryck|massa|kaka|biskvi|godis|mjölk|smör|spån|flarn|olja|cream|kex|mix|krokant|marsipan|potatis|glass|bar|dröm|tvål|schampo|kräm|skorpor|bullar|toffee|nougat|bakelse|musli|müsli|granola|sötmandel? i/i, 'inte hel mandel']] },
  { ids: ['chilisas'], shelf: 'chilisas', name: 'Chilisås', queries: ['chilisås'], include: /chilisås|chili sås/i,
    exclude: [[/sweet|dressing|chips|majonn|ketchup|dipp|nötter|sriracha|nudlar|kyckling/i, 'annan chilisås (sweet chili, sriracha) eller rätt']] },
  { ids: ['ketchup'], shelf: 'ketchup', name: 'Ketchup', queries: ['ketchup'], include: /ketchup/i,
    exclude: [[/chips|krydd|majonn|curry ketchup/i, 'chips eller kryddmix']] },
  { ids: ['nachochips'], shelf: 'nachochips', name: 'Nachochips', queries: ['nachochips', 'tortillachips'], include: /nacho|tortillachips|tortilla chips/i,
    exclude: [[/dip|sås|salsa|kit|kryddmix/i, 'dipp eller kit']], prefer: /havssalt|salta|salted|original/i },
  { ids: ['senap'], shelf: 'senap', name: 'Senap', queries: ['senap'], include: /senap/i,
    exclude: [[/frö|pulver|sill|dressing|majonn|sås|kyckling|korv|chips|gurka|honung.*dressing/i, 'inte senap på tub eller burk']], prefer: /senap original/i },
  { ids: ['tacosas'], shelf: 'tacosas', name: 'Tacosås', queries: ['tacosås'], include: /tacosås|taco sauce|taco sås/i },
  { ids: ['tomatpure'], shelf: 'tomatpure', name: 'Tomatpuré', queries: ['tomatpuré'], include: /tomatpur/i },
  { ids: ['vetemjol'], shelf: 'vetemjol', name: 'Vetemjöl', queries: ['vetemjöl'], include: /vetemjöl/i,
    exclude: [[/mix|bröd|kakor|pannkak|våffel|special|fullkorn|bovete|durum/i, 'mix eller annat mjöl']] },
  { ids: ['honung'], shelf: 'sotning', prefer: /honung svensk|honung flytande/i },
  { ids: ['strosocker'], shelf: 'sotning', prefer: /^strösocker$/i },
  { ids: ['havregryn'], shelf: 'grotgryn', prefer: /^havregryn$/i },
  { ids: ['pasta'], shelf: 'pasta', name: 'Pasta, torkad', queries: ['spaghetti', 'penne', 'makaroner', 'fusilli', 'pasta'],
    include: /spaghetti|penne|makaroner|fusilli|farfalle|rigatoni|tagliatelle|linguine|pasta|snabbmakaroner|gnocchi/i,
    exclude: [[/månader|haribo|frutta|curry|miso|sesam|ssamjang|slev|dadel|gryta|oxfilé|fläskfilé|pomodoro|stroganoff|klämmis|sour/i, 'inte pasta (godis, barnmat, rätt, kryddpasta)'], [/sås|pesto|färsk|fylld|tortellini|ravioli|lasagne|sallad|soppa|gratäng|bolognese|mac|carbonara|kit|chips|gnocchi|kyckling|fryst|lunch|skruv.*sallad|tomat|grädd|ost|krydd/i, 'inte torkad pasta']], prefer: /spaghetti/i },
  { ids: ['ris'], shelf: 'ris', name: 'Ris', queries: ['långkornigt ris', 'jasminris', 'basmatiris', 'ris'],
    include: /\bris\b|jasmin|basmati|långkorn/i,
    exclude: [[/hund|torrfoder|quick|2 min|10min|stroganoff|gryta|couscous|månader|paté|vov/i, 'djurmat, färdigrätt eller snabbris'], [/risgryn|riskakor|rismjöl|risnudlar|risotto|krisp|vinäger|mjölk|pudding|kakor|sallad|paella|chips|rispapper|vildris|grötris|dryck|puffat|wasa|kyckling|curry|biryani|snabb|portion|boil|påse|ugns|fryst|kokt/i, 'inte torrt ris (eller kokpåse, grötris, nudlar)']], prefer: /långkornigt ris/i },
  { ids: ['hamburgerbrod'], shelf: 'hamburgerbrod', prefer: /soft bun/i, name: 'Hamburgerbröd', queries: ['hamburgerbröd', 'brioche bröd'],
    include: /hamburgerbröd|burger.*bröd|bröd.*burger|brioche.*(bröd|bun)|burgerbröd/i,
    exclude: [[/dressing|ost|färs|krydd|baguette|rostbröd/i, 'inte hamburgerbröd']] },
  { ids: ['briochebrod'], shelf: 'hamburgerbrod', prefer: /brioche 4-pack|hamburgerbröd brioche(?! fullkorn)/i },
  { ids: ['bacon'], shelf: 'bacon', name: 'Bacon', queries: ['bacon'], include: /bacon/i,
    exclude: [[/mix|gryta|tortelloni|vego|chips|ost|korv|sås|krydd|smak|pizza|paj|majonn|lindade|linda|virad|pasta|quiche|dressing|röra|bites|snacks|godis|kyckling/i, 'produkt med bacon i']], prefer: /skivad/i },
  // Second round, 2026-10-22.
  { ids: ['blandfars'], shelf: 'kottfars', code: '101106143_ST' },
  { ids: ['notfars'], shelf: 'kottfars', code: '101106287_ST' },
  { ids: ['hamburgerfars-25'], shelf: 'kottfars', code: '101547577_ST' },
  { ids: ['kycklinglarfile'], shelf: 'kyckling', code: '101253219_KG' },
  { ids: ['kycklingfile'], shelf: 'kyckling', code: '101222270_ST' },
  { ids: ['hardost'], shelf: 'ost', code: '101241333_KG' },
  { ids: ['agg'], shelf: 'agg', name: 'Ägg', queries: ['ägg'], include: /^(eko )?ägg\b|(^|\s)ägg \d+ ?p/i,
    exclude: [[/vaktel|ank|pulver|vita|gula|kokta|skalade|flytande|nudlar|pasta|choklad|godis|påsk|röra|sallad|macka|likör|nog/i, 'inte hela hönsägg']],
    prefer: /24p frigående inomhus medium/i },
  { ids: ['lax'], shelf: 'lax', name: 'Laxfilé', queries: ['laxfilé'], include: /lax/i,
    exclude: [[/rökt|gravad|sås|burgare|pudding|sallad|sushi|panerad|röra|soppa|pastej|bites|rom\b|kaviar|grill|marinerad|örter|citron|teriyaki|smörgås|wrap|paj|lasagne|gratäng|skagen|katt|hund|sandwich|tärnad i|bowl|wok/i, 'inte rå laxfilé']],
    prefer: /laxfilé/i },
  { ids: ['blabar'], shelf: 'blabar', name: 'Blåbär', queries: ['blåbär'], include: /blåbär/i,
    exclude: [[/soppa|sylt|juice|yoghurt|dryck|muffin|pulver|torkade|choklad|smoothie|kräm|paj|müsli|musli|granola|\bte\b|glass|kaka|mix|marmelad|fil|kvarg|havre|pannkak|\bbar\b|godis|nektar|keso|scones|hallon/i, 'inte bara blåbär']],
    prefer: /stora blåbär.*frysta/i },
  { ids: ['jordgubbar'], shelf: 'jordgubbar', name: 'Jordgubbar', queries: ['jordgubbar'], include: /jordgubb/i,
    exclude: [[/soppa|sylt|juice|yoghurt|dryck|muffin|pulver|torkade|choklad|smoothie|kräm|paj|müsli|musli|granola|\bte\b|glass|kaka|mix|marmelad|fil|kvarg|havre|pannkak|\bbar\b|godis|nektar|tårta|mjölk|saft|rabarber|lakrits|sorbet|gelé|vingummi|dessert/i, 'inte bara jordgubbar']],
    prefer: /jordgubbar.*fryst/i },
  { ids: ['jalapeno'], shelf: 'jalapeno', name: 'Jalapeño', queries: ['jalapeno'], include: /jalape/i,
    exclude: [[/mayo|majonn|chips|ost|dip|sås|popcorn|majskakor|poppers|korv|salsa|krydd/i, 'inte jalapeño att laga med']], prefer: /hackad/i },
  { ids: ['citronsaft'], shelf: 'citronsaft', name: 'Citronsaft', queries: ['citronjuice', 'citronsaft'],
    include: /citron ?(juice|saft)|(juice|saft).*citron/i,
    exclude: [[/dryck|lemonad|ingefära|shot|lime|apelsin|koncentrat|sockerdricka|\bte\b|tonic/i, 'dryck eller blandning']] },
  { ids: ['kokosmjolk'], shelf: 'kokosmjolk', name: 'Kokosmjölk', queries: ['kokosmjölk'], include: /kokosmjölk/i,
    exclude: [[/soppa|dryck|curry|barista|\bris\b|glass|yoghurt|choklad|pulver|kaffe|nudlar|gryta/i, 'inte kokosmjölk att laga med']], prefer: /17-18/i },
  { ids: ['flaskfile'], shelf: 'flaskfile', name: 'Fläskfilé', queries: ['fläskfilé'], include: /fläskfilé/i,
    exclude: [[/marinerad|fylld|lindad|bacon|gryta|sås|grill|bbq|örter|vitlök|pepparrot|färdig|panerad|lövbiff|schnitzel|sous/i, 'marinerad, fylld eller färdigrätt']] },
  { ids: ['hogrev'], shelf: 'hogrev', name: 'Högrev', queries: ['högrev'], include: /högrev/i,
    exclude: [[/färs|burgare|gryta|kalops|bbq|pulled|soppa|biff|sous|marinerad|kokt/i, 'färs, marinerad eller färdigrätt']], prefer: /högrev bit/i },
  { ids: ['tacokrydda'], shelf: 'tacokrydda', name: 'Tacokrydda', queries: ['tacokrydda'], include: /taco.*krydd|krydd.*taco|taco spice|taco seasoning/i,
    prefer: /kryddmix original$/i },
]

/**
 * Produce, raw meat, fish, eggs, spices: a picture only. `q` is the search,
 * `pick` the hit to use, `avoid` what must not be it. Fresh produce prefers a
 * loose "Klass 1" item over a Garant bag of frozen cubes.
 */
const BILD: { id: string; q: string; pick: RegExp; avoid?: RegExp; fresh?: boolean }[] = [
  { id: 'apple', q: 'äpple', pick: /äpple/i, fresh: true },
  { id: 'avokado', q: 'avokado', pick: /avokado/i, avoid: /fryst|tärning|guacamole/i, fresh: true },
  { id: 'banan', q: 'banan', pick: /banan/i, avoid: /chips|torkad|smoothie|månader/i, fresh: true },
  { id: 'blabar', q: 'blåbär', pick: /blåbär/i },
  { id: 'citronsaft', q: 'citronjuice', pick: /citron/i },
  { id: 'jordgubbar', q: 'jordgubbar', pick: /jordgubbar/i },
  { id: 'broccoli', q: 'broccoli', pick: /broccoli/i, avoid: /fryst|soppa|mix/i, fresh: true },
  { id: 'champinjoner', q: 'champinjoner', pick: /champinjon/i, avoid: /burk|skivade i|fryst/i, fresh: true },
  { id: 'farsk-ingefara', q: 'ingefära', pick: /ingefära/i, avoid: /te|shot|dryck|malen|syltad|inlagd|kaka|pasta/i, fresh: true },
  { id: 'gul-lok', q: 'gul lök', pick: /gul lök|lök gul|^lök\b|gula lökar/i, avoid: /chips|stekt|rostad|soppa|fryst|röd|vit|purjo|sallad|schalott/i, fresh: true },
  { id: 'gurka', q: 'gurka', pick: /gurka/i, avoid: /smörgås|inlagd|saltgurka|ättik|pickles/i, fresh: true },
  { id: 'isbergssallad', q: 'isbergssallad', pick: /isberg/i, fresh: true },
  { id: 'jalapeno', q: 'jalapeno', pick: /jalape/i, avoid: /mayo|majonn|chips|ost|dip|sås|popcorn|majskakor/i },
  { id: 'morot', q: 'morötter', pick: /morot|morötter/i, avoid: /fryst|juice|riven|månader|kaka/i, fresh: true },
  { id: 'pak-choi', q: 'pak choi', pick: /pak ?choi/i, fresh: true },
  { id: 'potatis', q: 'potatis', pick: /potatis/i, avoid: /chips|mos|gratäng|pommes|klyft|stekt|bakelse|sallad|fryst|sötpotatis|pulver|månader/i, fresh: true },
  { id: 'purjolok', q: 'purjolök', pick: /purjo/i, avoid: /soppa|fryst/i, fresh: true },
  { id: 'rod-paprika', q: 'röd paprika', pick: /paprika röd|röd paprika/i, avoid: /grillad|burk|chips|pulver|fryst|sås|mix/i, fresh: true },
  { id: 'rodlok', q: 'rödlök', pick: /rödlök|lök röd/i, avoid: /chips|syltad|inlagd|picklad|marmelad|stekt|rostad/i, fresh: true },
  { id: 'salladslok', q: 'salladslök', pick: /salladslök/i, avoid: /fryst|chips/i, fresh: true },
  { id: 'spenat', q: 'spenat', pick: /spenat/i, avoid: /paj|soppa|stuvad|crêpes|pannkak|lasagne|fyllning/i, fresh: true },
  { id: 'tomat', q: 'tomater klass 1', pick: /tomat/i, avoid: /krossad|passerad|puré|soltorkad|burk|ketchup|sås|soppa|körsbär|cocktail|piccolo|plommon|snack|chips/i, fresh: true },
  { id: 'vitkal', q: 'vitkål', pick: /vitkål/i, avoid: /strimlad|sallad|coleslaw/i, fresh: true },
  { id: 'vitlok', q: 'vitlök', pick: /vitlök/i, avoid: /pressad|tub|chips|bröd|baguett|sås|olja|ost|krydd|granulat|pulver|svart|fryst|majonn|dressing/i, fresh: true },
  { id: 'zucchini', q: 'zucchini', pick: /zucchini/i, avoid: /fryst|spagetti|nudlar|chips/i, fresh: true },
  { id: 'cayennepeppar', q: 'cayennepeppar', pick: /cayenne/i },
  { id: 'currypulver', q: 'currypulver', pick: /curry/i, avoid: /paste|pasta|sås|ketchup|kyckling|gryta|ris|soppa|kokosmjölk|majonn|dressing/i },
  { id: 'dill', q: 'dill', pick: /dill/i, avoid: /chips|sill|sås|potatis|gurka|majonn|dressing|krydd/i, fresh: true },
  { id: 'farsk-koriander', q: 'koriander kruka', pick: /koriander/i, avoid: /malen|fröer|frö\b/i, fresh: true },
  { id: 'gurkmeja', q: 'gurkmeja malen', pick: /gurkmeja/i, avoid: /te\b|örtte|shot|dryck|kapsl|tablett/i },
  { id: 'kanel', q: 'kanel malen', pick: /kanel/i },
  { id: 'kryddpeppar-hel', q: 'kryddpeppar hel', pick: /kryddpeppar/i },
  { id: 'malen-koriander', q: 'koriander malen', pick: /koriander malen|malen koriander/i },
  { id: 'paprikapulver', q: 'paprikapulver', pick: /paprika/i },
  { id: 'salt', q: 'salt', pick: /salt/i, avoid: /flingsalt|havssalt|chips|nötter|jordnöt|lakrits|godis|mandel|kex|popcorn|örtsalt|seltin|smör|sötstark|karamell|jodfri/i },
  { id: 'spiskummin', q: 'spiskummin', pick: /spiskummin/i },
  { id: 'svartpeppar', q: 'svartpeppar malen', pick: /svartpeppar/i },
  { id: 'flaskfile', q: 'fläskfilé', pick: /fläskfilé/i },
  { id: 'flaskkarre', q: 'fläskkarré', pick: /karré/i },
  { id: 'hogrev', q: 'högrev', pick: /högrev/i },
  { id: 'kycklingfile', q: 'kycklingfilé', pick: /bröstfilé|kycklingfilé/i },
  { id: 'kycklinglarfile', q: 'kycklinglårfilé', pick: /lårfilé/i },
  { id: 'notfars', q: 'nötfärs 10%', pick: /nötfärs/i },
  { id: 'rimmat-sidflask', q: 'rimmat sidfläsk', pick: /sidfläsk/i },
  { id: 'lax', q: 'laxfilé', pick: /lax/i },
  { id: 'agg', q: 'ägg', pick: /ägg/i },
  { id: 'hardost', q: 'hushållsost', pick: /hushållsost/i },
  { id: 'buljongtarning', q: 'buljongtärning', pick: /buljong/i },
  { id: 'kokosmjolk', q: 'kokosmjölk', pick: /kokosmjölk/i, avoid: /soppa|dryck|curry/i },
  // Second round, 2026-10-22: the three that had no picture.
  { id: 'kardemumma-malen', q: 'kardemumma malen', pick: /kardemumma/i, avoid: /hel|kaffe|bröd|bulle|kaka|skorpor|te\b/i },
  { id: 'limejuice', q: 'limejuice', pick: /lime/i, avoid: /dryck|läsk|tonic|chips|cider|vatten|glass|godis|dressing|majonn/i },
  { id: 'rod-chili', q: 'chili röd', pick: /chili/i, avoid: /sås|pulver|flakes|flingor|torkad|chips|mix|krydd|olja|ketchup|majonn|sweet|nötter|jordnöt|choklad|bönor|con carne|pasta|grön|fryst|sylt|marmelad|godis/i, fresh: true },
  // For the two ReceptAPI imports of 2026-10-22.
  { id: 'dragon-torkad', q: 'dragon', pick: /dragon/i, avoid: /senap|sås|vinäger|bearnaise|frukt|dragonfly/i },
  { id: 'oregano-torkad', q: 'oregano', pick: /oregano/i, avoid: /chips|sås|olja|krydd(mix|blandning)|pizza|färsk|kruka|kex|vegansk|grillost|klass 1/i },
  { id: 'timjan-torkad', q: 'timjan', pick: /timjan/i, avoid: /chips|sås|olja|färsk|kruka|honung/i },
  { id: 'korsbarstomater', q: 'cocktailtomater', pick: /körsbär|cherry|cocktail/i, avoid: /burk|krossade|soltorkad|secchi|kräm|mutti|sås|chips|konserv/i, fresh: true },
  { id: 'sotpotatis', q: 'sötpotatis', pick: /sötpotatis/i, avoid: /chips|pommes|fryst|mos|soppa|klyft/i, fresh: true },
  { id: 'rodbeta', q: 'rödbetor', pick: /rödbet/i, avoid: /inlagd|skivad|kokt|sallad|chips|juice|burk|ättik|syltad/i, fresh: true },
  { id: 'palsternacka', q: 'palsternacka', pick: /palsternack/i, avoid: /chips|fryst|soppa|mos/i, fresh: true },
  { id: 'bambuskott', q: 'bambuskott', pick: /bamb/i },
  { id: 'lagerblad', q: 'lagerblad', pick: /lagerblad/i },
  { id: 'steklok', q: 'steklök', pick: /steklök/i },
  { id: 'chiliflakes', q: 'chiliflakes', pick: /^chili flakes/i },
  { id: 'persilja', q: 'persilja', pick: /persilja/i, avoid: /rot|torkad|fryst|sås|smör|chips|garant|påse|burk|tetra|korv|bearnaise/i, fresh: true },
]

// ---------------------------------------------------------------------------

const cachePath = (name: string) => join(CACHE, `${name}.json`)
const readCache = <T,>(name: string): T | null =>
  existsSync(cachePath(name)) ? (JSON.parse(readFileSync(cachePath(name), 'utf8')) as T) : null
const writeCache = (name: string, value: unknown) => {
  mkdirSync(CACHE, { recursive: true })
  writeFileSync(cachePath(name), JSON.stringify(value, null, 2))
}

async function sok(): Promise<void> {
  for (const b of BYT.filter((b) => b.queries)) {
    if (readCache(`byt-${b.shelf}`)) continue
    const hits = new Map<string, WillysHit>()
    for (const q of b.queries!) for (const h of await searchAll(q)) hits.set(h.code, h)
    writeCache(`byt-${b.shelf}`, [...hits.values()])
    console.log(`  ${b.shelf}: ${hits.size} träffar`)
  }
  for (const item of BILD) {
    if (readCache(`bild-${item.id}`)) continue
    const hits = await searchProducts(item.q, 20)
    writeCache(`bild-${item.id}`, hits)
    console.log(`  ${item.id}: ${hits.length} träffar`)
  }
}

function labelsFor(name: string): Record<string, string | number | boolean> {
  const l: Record<string, string | number | boolean> = {}
  if (/eko/i.test(name)) l.eko = true
  if (/laktosfri/i.test(name)) l.laktosfri = true
  if (/glutenfri/i.test(name)) l.glutenfri = true
  const fat = /(\d+(?:,\d+)?)\s*%/.exec(name)
  if (fat) l.fett = Number(fat[1]!.replace(',', '.'))
  return l
}

/** Writes every shelf below that has `queries`, or only the ones named. */
function hyllor(only: string[]): void {
  const pantry = new Map(loadPantry().map((e) => [e.id, e]))
  for (const b of BYT.filter((b) => b.queries && (only.length === 0 || only.includes(b.shelf)))) {
    const hits = readCache<WillysHit[]>(`byt-${b.shelf}`)
    if (!hits) throw new Error(`Kör "sok" först (${b.shelf} saknas).`)
    const entry = pantry.get(b.ids[0]!)!
    const old = existsSync(shelfPath(b.shelf)) ? loadShelf(b.shelf) : null
    const kept = new Map((old?.products ?? []).map((p) => [p.code, p]))
    const products: CatalogProduct[] = []
    const rejected: CatalogShelf['rejected'] = []
    for (const h of hits.sort((a, c) => a.name.localeCompare(c.name, 'sv'))) {
      const text = `${h.name} | ${h.line}`
      const rej = b.exclude?.find(([re]) => re.test(text))
      if (rej) rejected.push({ code: h.code, name: text, reason: rej[1] })
      else if (!b.include!.test(h.name)) rejected.push({ code: h.code, name: text, reason: 'inte i hyllans definition' })
      else products.push(kept.get(h.code) ?? { code: h.code, labels: labelsFor(h.name) })
    }
    const shelf = CatalogShelfSchema.parse({
      schemaVersion: 1,
      id: b.shelf,
      name: b.name,
      definition: {
        include: [`${b.name}: varianter av samma vara som kan stå i receptet i stället för varandra.`],
        exclude: [...new Set((b.exclude ?? []).map(([, why]) => `Inte: ${why}.`))],
      },
      queries: b.queries,
      products,
      rejected,
      undecided: [],
      // A product the density table does not know by name (Citron Juice) counts
      // in spoons through the density the saved entry already carries.
      ingredient: {
        category: b.category ?? entry.category,
        units: entry.units,
        defaultQuantity: entry.defaultQuantity,
        ...(entry.density !== null ? { density: entry.density, densityNote: entry.densityNote } : {}),
      },
      appliesTo: b.ids,
    })
    writeFileSync(shelfPath(b.shelf), `${JSON.stringify(shelf, null, 2)}\n`)
    console.log(`  ${b.shelf.padEnd(18)} ${String(products.length).padStart(3)} med, ${rejected.length} bort`)
  }
}

/** Garant first (not Eko), then a name the item prefers, then a shorter name — the plain product. */
function pickDefault(shelf: CatalogShelf, b: Byt): CatalogProduct | undefined {
  if (b.code) return shelf.products.find((p) => p.code === b.code)
  const score = (p: CatalogProduct) =>
    (/^garant$/i.test(p.brand ?? '') ? 4 : /^garant/i.test(p.brand ?? '') ? 2 : 0) +
    (b.prefer?.test(p.name ?? '') ? 5 : 0) -
    (p.name ?? '').length / 100
  return shelf.products.filter((p) => p.per100g && p.name).sort((x, y) => score(y) - score(x))[0]
}

/** Every recipe on disk, by id. */
function loadRecipes(): Map<string, Recipe> {
  return new Map(
    readdirSync(RECIPES_DIR)
      .filter((f) => f.endsWith('.json'))
      .map((f) => RecipeSchema.parse(JSON.parse(readFileSync(join(RECIPES_DIR, f), 'utf8'))))
      .map((r) => [r.id, r]),
  )
}

/**
 * Move every recipe row priced from `old` onto the switched entry, at the same
 * amount and unit, and keep the draft in step. Rows the new product cannot
 * count in are reported and left alone. Returns the ids of recipes touched.
 */
function moveRecipes(recipes: Map<string, Recipe>, old: PantryIngredient, now: PantryIngredient): string[] {
  const touched: string[] = []
  for (const recipe of recipes.values()) {
    const uses = (row: { fdcDataType: string | null; fdcId: number | null }) =>
      row.fdcDataType === old.fdcDataType && row.fdcId === old.fdcId
    if (!recipe.ingredients.some(uses)) continue
    const ingredients = recipe.ingredients.map((row) => {
      if (!uses(row)) return row
      const moved = withProduct(row, now)
      if (!moved) console.log(`    ! ${recipe.title}: ${now.name} går inte att räkna i ${row.unit} — raden lämnas`)
      return moved ?? row
    })
    const updated = RecipeSchema.parse({
      ...recipe,
      ingredients,
      nutrition: deriveNutrition(ingredients, recipe.servings),
      meta: { ...recipe.meta, verified: false, updatedAt: today() },
    })
    const path = join(RECIPES_DIR, `${recipe.id}.json`)
    writeFileSync(`${path}.tmp`, `${JSON.stringify(updated, null, 2)}\n`)
    renameSync(`${path}.tmp`, path)
    syncDraftFromRecipe(updated)
    recipes.set(recipe.id, updated)
    touched.push(recipe.id)
  }
  return touched
}

function byt(dryRun: boolean): void {
  const pantry = new Map(loadPantry().map((e) => [e.id, e]))
  const recipes = loadRecipes()
  const before = new Map([...recipes.values()].map((r) => [r.id, r.nutrition.perServing.kcal]))
  const touched = new Set<string>()
  const taken = new Map([...pantry.values()].filter((e) => e.fdcDataType === 'Willys').map((e) => [e.fdcId, e.id]))
  for (const b of BYT) {
    const shelf = loadShelf(b.shelf)
    // Shelves that already existed get the ids added to appliesTo.
    if (!b.queries) {
      const add = b.ids.filter((id) => !shelf.appliesTo.includes(id))
      if (add.length && !dryRun) {
        writeFileSync(shelfPath(shelf.id), `${JSON.stringify(CatalogShelfSchema.parse({ ...shelf, appliesTo: [...shelf.appliesTo, ...add] }), null, 2)}\n`)
      }
    }
    for (const id of b.ids) {
      const entry = pantry.get(id)
      if (!entry || entry.fdcDataType === 'Willys') continue
      const pick = pickDefault(shelf, b)
      if (!pick) {
        console.log(`  ! ${id}: ingen hämtad produkt på hyllan ${shelf.id} — kör katalog.ts bygg ${shelf.id}`)
        continue
      }
      const n = numericId(pick.code)
      if (taken.has(n) && taken.get(n) !== id) {
        console.log(`  ! ${id}: ${pick.brand} ${pick.name} är redan sparad som "${taken.get(n)}" — hoppar över`)
        continue
      }
      const before = entry.per100g.kcal
      const after = pick.per100g!.kcal
      const flag = Math.abs(after - before) / Math.max(before, 1) > 0.25 ? '  ← stor skillnad, kontrollera' : ''
      console.log(`  ${dryRun ? '~' : '+'} ${id.padEnd(20)} ${before} → ${after} kcal/100 g  ${pick.brand} ${pick.name} ${pick.size ?? ''}${flag}`)
      if (dryRun) continue
      taken.set(n, id)
      const source = entry.fdcDataType === 'Livsmedelsverket' ? `Livsmedelsverket ${entry.fdcId}` : `USDA ${entry.fdcId}`
      let image = entry.image
      if (pick.image && existsSync(join(IMAGES_DIR, pick.image))) {
        const file = `${INGREDIENT_IMAGE_SUBDIR}/${id}.jpg`
        copyFileSync(join(IMAGES_DIR, pick.image), join(IMAGES_DIR, file))
        image = { file, source: 'willys', alt: entry.name, photographer: null, photographerUrl: null, sourceUrl: productUrl(n) }
      }
      // A USDA entry counted pieces and spoons through its portion table, which
      // a Willys product does not have. Keep what those units resolved through:
      // the density the portions implied, a piece weight from the new pack.
      let { density, densityNote, pieceGrams, pieceGramsNote } = entry
      const implied = impliedDensity(entry.portions)
      if (density === null && implied && entry.units.some((u) => ['dl', 'msk', 'tsk', 'krm'].includes(u))) {
        density = Math.round(implied.density * 1000) / 1000
        densityNote = `Från den tidigare USDA-posten: ${implied.source}.`
      }
      if (pieceGrams === null && entry.units.includes('st')) {
        const pack = piecesInPack(pick.name ?? '', pick.size ?? '')
        if (pack) {
          pieceGrams = Math.round((pack.packGrams / pack.count) * 10) / 10
          pieceGramsNote = `${pack.packGrams} g / ${pack.count} st ur förpackningen.`
        }
      }
      const draft = {
        ...entry,
        fdcId: n,
        fdcDataType: 'Willys' as const,
        fdcDescription: [pick.brand, pick.name, pick.size].filter(Boolean).join(' '),
        per100g: pick.per100g!,
        portions: [],
        density,
        densityNote,
        pieceGrams,
        pieceGramsNote,
      }
      const broken = entry.units.filter((u) => {
        try {
          resolveGrams(1, u, draft.name, [], overridesFor(draft))
          return false
        } catch {
          return true
        }
      })
      if (broken.length) {
        console.log(`    ! ${id}: ${broken.join('/')} går inte att räkna efter bytet — hoppar över`)
        continue
      }
      const switched = savePantryEntry({
        ...draft,
        image,
        notes: [
          entry.notes,
          `Bytt till Willys ${today()} (Garant som standard): tidigare ${source} "${entry.fdcDescription}", ${before} kcal/100 g.`,
        ].filter(Boolean).join(' '),
        resolvedAt: pick.fetchedAt ?? today(),
      })
      for (const id of moveRecipes(recipes, entry, switched)) touched.add(id)
    }
  }

  if (touched.size === 0) return
  console.log('\n  Recept, kcal per portion:')
  for (const id of [...touched].sort()) {
    const r = recipes.get(id)!
    const was = before.get(id)!
    const is = r.nutrition.perServing.kcal
    const meal = r.tags.includes('middag') || r.tags.includes('lunch')
    const flag = meal && (is < 600 || is > 750) ? '  ← utanför 600–750' : ''
    console.log(`    ${r.title.padEnd(48)} ${Math.round(was)} → ${Math.round(is)}${flag}`)
  }
}

async function bilder(dryRun: boolean): Promise<void> {
  const pantry = new Map(loadPantry().map((e) => [e.id, e]))
  for (const item of BILD) {
    const entry = pantry.get(item.id)
    if (!entry || entry.image?.source === 'willys') continue
    const hits = readCache<WillysHit[]>(`bild-${item.id}`)
    if (!hits) throw new Error(`Kör "sok" först (${item.id} saknas).`)
    // Fresh produce: a loose "Klass 1" item first (a Garant hit is often a
    // frozen bag). Everything else: Garant first. Then the first match.
    const matches = hits.filter((h) => item.pick.test(h.name) && !item.avoid?.test(`${h.name} ${h.line}`))
    const loose = matches.find((h) => /klass 1/i.test(h.name))
    const garant = matches.find((h) => /^garant$/i.test(h.manufacturer))
    const hit = (item.fresh ? loose ?? garant : garant ?? loose) ?? matches[0]
    if (!hit) {
      console.log(`  - ${item.id}: ingen träff som passar`)
      continue
    }
    console.log(`  ${dryRun ? '~' : '+'} ${item.id.padEnd(18)} ${hit.manufacturer} ${hit.name} | ${hit.line}`)
    if (dryRun) continue
    const listing = await getListing(hit.code)
    if (!listing.imageUrl) continue
    const image = await savePackshot(listing.imageUrl, entry.id, entry.name, numericId(hit.code))
    if (!image) continue
    savePantryEntry({ ...entry, image: { ...image, alt: `Exempel: ${[listing.manufacturer, listing.name].filter(Boolean).join(' ')}` } })
  }
}

const [command] = process.argv.slice(2)
const dryRun = process.argv.includes('--dry-run')
try {
  if (command === 'sok') await sok()
  else if (command === 'hyllor') hyllor(process.argv.slice(3).filter((a) => !a.startsWith('--')))
  else if (command === 'byt') byt(dryRun)
  else if (command === 'bilder') await bilder(dryRun)
  else {
    console.log('Usage: npx tsx scripts/migrate-to-willys.ts sok | hyllor | byt [--dry-run] | bilder [--dry-run]')
    process.exit(1)
  }
} catch (error) {
  console.error(`\nError: ${(error as Error).message}\n`)
  process.exit(1)
}

