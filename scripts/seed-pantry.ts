/**
 * Seeds data/ingredients/ with Swedish staples.
 *
 *   npx tsx scripts/seed-pantry.ts            # add anything missing
 *   npx tsx scripts/seed-pantry.ts --refresh  # re-pull every entry from its source
 *
 * Safe to run repeatedly: an ingredient that already exists is left alone unless
 * --refresh is passed, so a corrected name or note is never clobbered.
 *
 * `slvId` is a Livsmedelsverket livsmedelsnummer, the preferred source since
 * 2026-09-10; `fdcId` is USDA, kept where Livsmedelsverket has no record. The
 * USDA ids were chosen deliberately and checked to be retrievable — USDA
 * misroutes a large share of detail requests, and several plausible Foundation
 * records (330137 nonfat Greek yogurt, 328637 cheddar, 748278 canola oil) return
 * 404 on every attempt.
 *
 * `willysId` marks the entries moved to their Willys product (Garant by default)
 * on 2026-10-20. Even where a seed still names an older source, an entry saved
 * as Willys refreshes from its own Willys product (resolveIntoPantry), so
 * --refresh can never move it back to the table record.
 *
 * Note that --refresh on a migrated entry re-applies these editorial fields but
 * does NOT restore the pieceGrams/density the migration carried over from
 * USDA (those live only in the JSON), so refresh sparingly and validate after.
 */

import { resolveIntoPantry } from './lib/pantry.ts'
import type { ResolveOptions } from './lib/pantry.ts'

type Seed = Omit<ResolveOptions, 'refresh'>

const SEEDS: Seed[] = [
  // --- Grönsaker ---
  { id: 'gul-lok', units: ['st','g'], defaultQuantity: 1, name: 'Gul lök', category: 'grönsaker', slvId: 344, aliases: ['lök'], photoQuery: 'yellow onion' },
  { id: 'steklok', units: ['st','g'], defaultQuantity: 10, pieceGrams: 20, pieceGramsNote: 'små gula lökar, ~20 g st (Garant Steklök 250 g ≈ 12 st). Uppskattning.', name: 'Steklök', category: 'grönsaker', fdcId: 790646, aliases: ['små lökar'], notes: 'Små gula lökar. Livsmedelsverkets gula lök (344, 39 kcal/100 g) är redan gul-lok och en källpost kan bara höra till en ingrediens, så USDA:s gula lök (38 kcal) används. Willys Garant Steklök har ingen näringsdeklaration.', photoQuery: 'small yellow onions' },
  { id: 'vitlok', units: ['klyfta','g'], defaultQuantity: 2, name: 'Vitlök', category: 'grönsaker', slvId: 371, photoQuery: 'garlic bulb' },
  { id: 'purjolok', units: ['g'], defaultQuantity: 100, name: 'Purjolök', category: 'grönsaker', slvId: 354, photoQuery: 'leek vegetable' },
  { id: 'morot', units: ['st','g'], defaultQuantity: 2, name: 'Morot', category: 'grönsaker', slvId: 289, aliases: ['morötter'], photoQuery: 'carrots' },
  { id: 'potatis', units: ['g','st'], defaultQuantity: 300, name: 'Potatis', category: 'grönsaker', slvId: 4457, photoQuery: 'potatoes' },
  { id: 'rod-paprika', units: ['st','g'], defaultQuantity: 1, name: 'Röd paprika', category: 'grönsaker', slvId: 351, aliases: ['paprika'], photoQuery: 'red bell pepper' },
  { id: 'broccoli', units: ['g'], defaultQuantity: 300, name: 'Broccoli', category: 'grönsaker', slvId: 325, photoQuery: 'broccoli' },
  { id: 'spenat', units: ['g'], defaultQuantity: 100, name: 'Spenat', category: 'grönsaker', slvId: 4941, aliases: ['babyspenat'], photoQuery: 'fresh spinach leaves' },
  { id: 'zucchini', units: ['st','g'], defaultQuantity: 1, name: 'Zucchini', category: 'grönsaker', slvId: 362, aliases: ['squash'], photoQuery: 'zucchini' },
  { id: 'gurka', units: ['g'], defaultQuantity: 100, name: 'Gurka', category: 'grönsaker', slvId: 339, photoQuery: 'cucumber' },
  { id: 'champinjoner', units: ['g'], defaultQuantity: 200, name: 'Champinjoner', category: 'grönsaker', slvId: 333, aliases: ['svamp'], photoQuery: 'white mushrooms' },
  { id: 'kalvfond', units: ['tsk','msk'], defaultQuantity: 2, name: 'Kalvfond', category: 'skafferi', willysId: '101726390', aliases: ['fond'], notes: 'Koncentrerad flytande fond: 180 ml räcker till 4 l, alltså ca 1 tsk per dl vatten.', photoQuery: 'veal stock' },
  { id: 'krossade-tomater', units: ['g','dl'], defaultQuantity: 400, name: 'Krossade tomater', category: 'grönsaker', willysId: '101285406', aliases: ['tomatkross'], photoQuery: 'canned crushed tomatoes' },
  { id: 'farsk-ingefara', units: ['g'], defaultQuantity: 15, name: 'Färsk ingefära', category: 'grönsaker', slvId: 2269, aliases: ['ingefära'], photoQuery: 'ginger root' },

  // --- Frukt ---
  { id: 'apple', units: ['st','g'], defaultQuantity: 1, name: 'Äpple', category: 'frukt', slvId: 588, photoQuery: 'red apple' },
  { id: 'banan', units: ['st','g'], defaultQuantity: 1, name: 'Banan', category: 'frukt', slvId: 553, photoQuery: 'bananas' },
  { id: 'blabar', units: ['g','dl'], defaultQuantity: 100, name: 'Blåbär', category: 'frukt', slvId: 555, photoQuery: 'blueberries' },
  { id: 'jordgubbar', units: ['g'], defaultQuantity: 100, name: 'Jordgubbar', category: 'frukt', slvId: 526, photoQuery: 'strawberries' },
  { id: 'citronsaft', units: ['msk','tsk','dl'], defaultQuantity: 1, name: 'Citronsaft', category: 'frukt', slvId: 645, aliases: ['citron'], photoQuery: 'lemon juice' },

  // --- Kött och fisk ---
  { id: 'kycklingfile', units: ['g'], defaultQuantity: 150, name: 'Kycklingfilé', category: 'kött', slvId: 1173, aliases: ['kycklingbröst'], photoQuery: 'raw chicken breast' },
  { id: 'kycklinglarfile', units: ['g'], defaultQuantity: 150, name: 'Kycklinglårfilé', category: 'kött', slvId: 1174, aliases: ['kycklinglår'], photoQuery: 'raw chicken thigh' },
  { id: 'notfars', units: ['g'], defaultQuantity: 150, name: 'Nötfärs 12%', aliases: ['nötfärs'], category: 'kött', slvId: 951, photoQuery: 'raw ground beef' },
  { id: 'blandfars', units: ['g'], defaultQuantity: 200, name: 'Blandfärs 50/50', category: 'kött', slvId: 2499, aliases: ['blandfärs 50/50'], photoQuery: 'raw ground meat' },
  { id: 'falukorv', units: ['g'], defaultQuantity: 250, name: 'Falukorv', category: 'kött', willysId: '101190071', photoQuery: 'falukorv sausage' },
  { id: 'lax', units: ['g'], defaultQuantity: 150, name: 'Laxfilé', category: 'fisk', slvId: 1255, aliases: ['lax'], photoQuery: 'raw salmon fillet' },
  { id: 'tonfisk-i-vatten', units: ['g'], defaultQuantity: 100, name: 'Tonfisk i vatten', category: 'fisk', willysId: '101361685', aliases: ['tonfisk'], photoQuery: 'canned tuna' },

  // --- Mejeri och ägg ---
  { id: 'agg', units: ['st','g'], defaultQuantity: 2, pieceGrams: 50, pieceGramsNote: 'svenskt M-ägg utan skal; USDA:s "medium" är 44 g, vilket är ett amerikanskt mått', name: 'Ägg', category: 'ägg', slvId: 1225, photoQuery: 'eggs' },
  { id: 'standardmjolk', units: ['dl','msk','g'], defaultQuantity: 2, name: 'Standardmjölk 3%', category: 'mejeri', willysId: '101222615', aliases: ['mjölk', 'laktosfri mjölk'], photoQuery: 'glass of milk' },
  { id: 'vispgradde', units: ['dl','msk','g'], defaultQuantity: 1, name: 'Vispgrädde', category: 'mejeri', willysId: '101232590', aliases: ['grädde'], photoQuery: 'heavy cream pouring' },
  { id: 'grekisk-yoghurt', units: ['dl','g'], defaultQuantity: 2, name: 'Grekisk yoghurt, fettfri', category: 'mejeri', willysId: '101599654', aliases: ['yoghurt'], photoQuery: 'greek yogurt bowl' },
  { id: 'keso', units: ['g','dl'], defaultQuantity: 150, name: 'Keso', category: 'mejeri', willysId: '101239399', aliases: ['cottage cheese'], photoQuery: 'cottage cheese' },
  { id: 'hardost', units: ['g'], defaultQuantity: 30, name: 'Hårdost', category: 'mejeri', slvId: 79, aliases: ['ost', 'riven ost'], notes: 'Hårdost 26 % — hushållsost, det vanligaste rivosten. Tidigare USDA gouda. Tidigare USDA SR Legacy 171241 "Cheese, gouda" (356 kcal/100 g); bytt till Livsmedelsverket 2026-09-10. Bytt till Willys 2026-10-22 (Garant som standard): tidigare Livsmedelsverket 79 "Ost hårdost fett 26%", 337 kcal/100 g.', photoQuery: 'gouda cheese wedge' },
  { id: 'smor', units: ['g','msk'], defaultQuantity: 15, name: 'Smör', category: 'fett och olja', willysId: '101244260', photoQuery: 'butter block' },

  // --- Skafferi ---
  { id: 'olivolja', units: ['msk','tsk','g'], defaultQuantity: 1, name: 'Olivolja', category: 'fett och olja', willysId: '101290882', photoQuery: 'olive oil bottle' },
  { id: 'rapsolja', units: ['msk','tsk','g'], defaultQuantity: 1, name: 'Rapsolja', category: 'fett och olja', willysId: '101302959', photoQuery: 'rapeseed oil' },
  { id: 'ris', units: ['dl','g'], defaultQuantity: 1, name: 'Ris, långkornigt', category: 'spannmål', willysId: '101254022', aliases: ['ris'], photoQuery: 'white rice grains' },
  { id: 'pasta', units: ['g','dl'], defaultQuantity: 100, name: 'Pasta, torkad', category: 'spannmål', willysId: '101548683', photoQuery: 'dry pasta' },
  { id: 'havregryn', units: ['dl','g'], defaultQuantity: 1, name: 'Havregryn', category: 'spannmål', willysId: '101833307', photoQuery: 'rolled oats' },
  { id: 'roda-linser', units: ['dl','g'], defaultQuantity: 2, name: 'Röda linser', category: 'baljväxter', willysId: '101543074', aliases: ['linser'], photoQuery: 'red lentils' },
  { id: 'kikartor', units: ['g','dl'], defaultQuantity: 240, name: 'Kikärtor', category: 'baljväxter', willysId: '101281323', photoQuery: 'chickpeas' },
  { id: 'kokosmjolk', units: ['g','dl'], defaultQuantity: 250, name: 'Kokosmjölk', category: 'skafferi', slvId: 1590, photoQuery: 'coconut milk' },
  { id: 'mandel', units: ['g','dl'], defaultQuantity: 30, name: 'Mandel', category: 'nötter och frön', willysId: '101325486', photoQuery: 'almonds' },
  { id: 'honung', units: ['msk','tsk','g'], defaultQuantity: 1, name: 'Honung', category: 'skafferi', willysId: '101215222', photoQuery: 'honey jar' },

  // --- Kryddor ---
  { id: 'salt', units: ['tsk','krm','msk','g'], defaultQuantity: 1, name: 'Salt', category: 'kryddor', slvId: 1975, photoQuery: 'salt' },
  { id: 'svartpeppar', units: ['krm','tsk','g'], defaultQuantity: 1, name: 'Svartpeppar', category: 'kryddor', fdcId: 170931, aliases: ['peppar'], photoQuery: 'black peppercorns' },
  { id: 'spiskummin', units: ['tsk','msk','krm','g'], defaultQuantity: 1, name: 'Spiskummin', category: 'kryddor', slvId: 7199, photoQuery: 'cumin spice' },
  { id: 'malen-koriander', units: ['tsk','msk','krm','g'], defaultQuantity: 1, name: 'Malen koriander', category: 'kryddor', slvId: 7197, photoQuery: 'coriander seeds' },
  { id: 'gurkmeja', units: ['tsk','krm','g'], defaultQuantity: 1, name: 'Gurkmeja', category: 'kryddor', slvId: 7198, photoQuery: 'turmeric powder' },
  { id: 'paprikapulver', units: ['tsk','msk','g'], defaultQuantity: 1, name: 'Paprikapulver', category: 'kryddor', fdcId: 171329, photoQuery: 'paprika powder' },
  { id: 'chiliflakes', units: ['tsk','krm','g'], defaultQuantity: 0.5, density: 0.36, densityNote: '~1,8 g per tsk krossad torkad chili (samma som USDA:s 1 tsp cayenne); flingorna är luftiga. Uppskattning.', name: 'Chiliflakes', category: 'kryddor', fdcId: 168570, aliases: ['chiliflingor', 'krossad chili'], notes: 'Torkad stark chili (USDA 168570); Kockens Chili Flakes har ingen näringsdeklaration hos Willys.', photoQuery: 'red chili flakes' },
  { id: 'cayennepeppar', units: ['krm','tsk','g'], defaultQuantity: 1, name: 'Cayennepeppar', category: 'kryddor', fdcId: 170932, aliases: ['chili'], photoQuery: 'cayenne pepper powder' },
  { id: 'kanel', units: ['tsk','krm','g'], defaultQuantity: 1, name: 'Kanel', category: 'kryddor', slvId: 2306, photoQuery: 'cinnamon sticks' },
  { id: 'farsk-koriander', units: ['g'], defaultQuantity: 10, name: 'Färsk koriander', category: 'kryddor', slvId: 7193, aliases: ['koriander'], photoQuery: 'fresh cilantro' },
  { id: 'dill', units: ['g'], defaultQuantity: 10, name: 'Dill', category: 'kryddor', slvId: 377, photoQuery: 'fresh dill' },
]

const refresh = process.argv.includes('--refresh')

let created = 0
let kept = 0
const failed: string[] = []

console.log(`\n${SEEDS.length} ingredienser att gå igenom${refresh ? ' (--refresh)' : ''}...\n`)

for (const seed of SEEDS) {
  try {
    const { entry, created: isNew } = await resolveIntoPantry({ ...seed, refresh })
    if (isNew || refresh) {
      created += isNew ? 1 : 0
      console.log(
        `  ${isNew ? '+' : '~'} ${entry.name.padEnd(28)} ${String(entry.per100g.kcal).padStart(6)} kcal/100 g` +
          `  ${entry.portions.length} portioner  ${entry.image ? 'bild' : 'ingen bild'}`,
      )
    } else {
      kept += 1
    }
  } catch (error) {
    failed.push(`${seed.name} (${seed.fdcId}): ${(error as Error).message.slice(0, 90)}`)
    console.error(`  ! ${seed.name} — ${(error as Error).message.slice(0, 90)}`)
  }
}

console.log(`\n  ${created} nya, ${kept} fanns redan, ${failed.length} misslyckades\n`)
if (failed.length > 0) process.exit(1)
