/**
 * Seeds data/ingredients/ with Swedish staples.
 *
 *   npx tsx scripts/seed-pantry.ts            # add anything missing
 *   npx tsx scripts/seed-pantry.ts --refresh  # re-pull every entry from its source
 *
 *   npx tsx scripts/seed-pantry.ts <id> …    # only these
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
  { id: 'gul-lok', units: ['st','g'], defaultQuantity: 1, name: 'Gul lök', category: 'grönsaker', slvId: 344, aliases: ['lök'] },
  { id: 'steklok', units: ['st','g'], defaultQuantity: 10, pieceGrams: 20, pieceGramsNote: 'små gula lökar, ~20 g st (Garant Steklök 250 g ≈ 12 st). Uppskattning.', name: 'Steklök', category: 'grönsaker', fdcId: 790646, aliases: ['små lökar'], notes: 'Små gula lökar. Livsmedelsverkets gula lök (344, 39 kcal/100 g) är redan gul-lok och en källpost kan bara höra till en ingrediens, så USDA:s gula lök (38 kcal) används. Willys Garant Steklök har ingen näringsdeklaration.' },
  { id: 'vitlok', units: ['klyfta','g'], defaultQuantity: 2, name: 'Vitlök', category: 'grönsaker', slvId: 371 },
  { id: 'purjolok', units: ['g'], defaultQuantity: 100, name: 'Purjolök', category: 'grönsaker', slvId: 354 },
  { id: 'morot', units: ['st','g'], defaultQuantity: 2, name: 'Morot', category: 'grönsaker', slvId: 289, aliases: ['morötter'] },
  { id: 'potatis', units: ['g','st'], defaultQuantity: 300, name: 'Potatis', category: 'grönsaker', slvId: 4457 },
  { id: 'rod-paprika', units: ['st','g'], defaultQuantity: 1, name: 'Röd paprika', category: 'grönsaker', slvId: 351, aliases: ['paprika'] },
  { id: 'gul-paprika', units: ['st','g'], defaultQuantity: 1, pieceGrams: 119, pieceGramsNote: 'som röd paprika: medelstor 119 g (USDA SR Legacy 170108).', name: 'Gul paprika', category: 'grönsaker', kind: 'paprika-gul', slvId: 381 },
  { id: 'orange-paprika', units: ['st','g'], defaultQuantity: 1, pieceGrams: 119, pieceGramsNote: 'som röd paprika: medelstor 119 g (USDA SR Legacy 170108).', name: 'Orange paprika', category: 'grönsaker', kind: 'paprika-orange', fdcId: 2258591, notes: 'Livsmedelsverket har ingen orange paprika, så USDA:s siffra används.' },
  { id: 'gron-paprika', units: ['st','g'], defaultQuantity: 1, pieceGrams: 119, pieceGramsNote: 'som röd paprika: medelstor 119 g (USDA SR Legacy 170108).', name: 'Grön paprika', category: 'grönsaker', kind: 'paprika-gron', slvId: 350 },
  { id: 'grona-oliver', units: ['g','st'], defaultQuantity: 50, pieceGrams: 4, pieceGramsNote: 'som svarta oliver: ≈ 4 g.', name: 'Gröna oliver', category: 'skafferi', kind: 'oliver-grona', slvId: 401, notes: 'Livsmedelsverkets oliver är fyllda med paprika.' },
  { id: 'grona-vindruvor', units: ['g','st'], defaultQuantity: 100, pieceGrams: 5, pieceGramsNote: 'en kärnfri druva ≈ 5 g (USDA: tio druvor 49 g).', name: 'Gröna vindruvor', category: 'frukt', kind: 'vindruvor-grona', slvId: 6333, aliases: ['vindruvor', 'druvor'] },
  { id: 'roda-vindruvor', units: ['g','st'], defaultQuantity: 100, pieceGrams: 5, pieceGramsNote: 'en kärnfri druva ≈ 5 g (USDA: tio druvor 49 g).', name: 'Röda vindruvor', category: 'frukt', kind: 'vindruvor-roda', slvId: 6334, aliases: ['vindruvor', 'druvor'] },
  { id: 'broccoli', units: ['g'], defaultQuantity: 300, name: 'Broccoli', category: 'grönsaker', slvId: 325 },
  { id: 'spenat', units: ['g'], defaultQuantity: 100, name: 'Spenat', category: 'grönsaker', slvId: 4941, aliases: ['babyspenat'] },
  { id: 'zucchini', units: ['st','g'], defaultQuantity: 1, name: 'Zucchini', category: 'grönsaker', slvId: 362, aliases: ['squash'] },
  { id: 'gurka', units: ['g'], defaultQuantity: 100, name: 'Gurka', category: 'grönsaker', slvId: 339 },
  { id: 'champinjoner', units: ['g'], defaultQuantity: 200, name: 'Champinjoner', category: 'grönsaker', slvId: 333, aliases: ['svamp'] },
  { id: 'kalvfond', units: ['tsk','msk'], defaultQuantity: 2, name: 'Kalvfond', category: 'skafferi', willysId: '101726390', aliases: ['fond'], notes: 'Koncentrerad flytande fond: 180 ml räcker till 4 l, alltså ca 1 tsk per dl vatten.' },
  { id: 'krossade-tomater', units: ['g','dl'], defaultQuantity: 400, name: 'Krossade tomater', category: 'grönsaker', willysId: '101285406', aliases: ['tomatkross'] },
  { id: 'farsk-ingefara', units: ['g'], defaultQuantity: 15, name: 'Färsk ingefära', category: 'grönsaker', slvId: 2269, aliases: ['ingefära'] },

  // --- Frukt ---
  { id: 'apple', units: ['st','g'], defaultQuantity: 1, name: 'Äpple', category: 'frukt', slvId: 588 },
  { id: 'banan', units: ['st','g'], defaultQuantity: 1, name: 'Banan', category: 'frukt', slvId: 553 },
  { id: 'blabar', units: ['g','dl'], defaultQuantity: 100, name: 'Blåbär', category: 'frukt', slvId: 555 },
  { id: 'jordgubbar', units: ['g'], defaultQuantity: 100, name: 'Jordgubbar', category: 'frukt', slvId: 526 },
  { id: 'citron', units: ['st','msk','tsk'], defaultQuantity: 1, name: 'Citron', category: 'frukt', slvId: 645, pieceGrams: 46, pieceGramsNote: 'Saften av en citron, 3 msk ≈ 46 g: det är saften som räknas, inte skalet.', aliases: ['citronsaft', 'citronjuice', 'pressad citron'] },

  // --- Kött och fisk ---
  { id: 'kycklingfile', units: ['g'], defaultQuantity: 150, name: 'Kycklingfilé', category: 'kött', slvId: 1173, aliases: ['kycklingbröst'] },
  { id: 'kycklinglarfile', units: ['g'], defaultQuantity: 150, name: 'Kycklinglårfilé', category: 'kött', slvId: 1174, aliases: ['kycklinglår'] },
  { id: 'notfars', units: ['g'], defaultQuantity: 150, name: 'Nötfärs 12%', aliases: ['nötfärs'], category: 'kött', slvId: 951 },
  { id: 'blandfars', units: ['g'], defaultQuantity: 200, name: 'Blandfärs 50/50', category: 'kött', slvId: 2499, aliases: ['blandfärs 50/50'] },
  { id: 'falukorv', units: ['g'], defaultQuantity: 250, name: 'Falukorv', category: 'kött', willysId: '101190071' },
  { id: 'lax', units: ['g'], defaultQuantity: 150, name: 'Laxfilé', category: 'fisk', slvId: 1255, aliases: ['lax'] },
  { id: 'tonfisk-i-vatten', units: ['g'], defaultQuantity: 100, name: 'Tonfisk i vatten', category: 'fisk', willysId: '101361685', aliases: ['tonfisk'] },

  // --- Mejeri och ägg ---
  { id: 'agg', units: ['st','g'], defaultQuantity: 2, pieceGrams: 50, pieceGramsNote: 'svenskt M-ägg utan skal; USDA:s "medium" är 44 g, vilket är ett amerikanskt mått', name: 'Ägg', category: 'ägg', slvId: 1225 },
  { id: 'standardmjolk', units: ['dl','msk','g'], defaultQuantity: 2, name: 'Standardmjölk, laktosfri', category: 'mejeri', willysId: '101222615', aliases: ['mjölk', 'laktosfri mjölk', 'Standardmjölk 3 %', 'gårdsmjölk'] },
  { id: 'vispgradde', units: ['dl','msk','g'], defaultQuantity: 1, name: 'Vispgrädde', category: 'mejeri', willysId: '101232590', aliases: ['grädde'] },
  { id: 'grekisk-yoghurt', units: ['dl','g'], defaultQuantity: 2, name: 'Grekisk yoghurt, fettfri', category: 'mejeri', willysId: '101599654', aliases: ['yoghurt'] },
  { id: 'keso', units: ['g','dl'], defaultQuantity: 150, name: 'Keso', category: 'mejeri', willysId: '101239399', aliases: ['cottage cheese'] },
  { id: 'hardost', units: ['g'], defaultQuantity: 30, name: 'Hårdost', category: 'mejeri', slvId: 79, aliases: ['ost', 'riven ost'], notes: 'Hårdost 26 % — hushållsost, det vanligaste rivosten. Tidigare USDA gouda. Tidigare USDA SR Legacy 171241 "Cheese, gouda" (356 kcal/100 g); bytt till Livsmedelsverket 2026-09-10. Bytt till Willys 2026-10-22 (Garant som standard): tidigare Livsmedelsverket 79 "Ost hårdost fett 26%", 337 kcal/100 g.' },
  { id: 'smor', units: ['g','msk'], defaultQuantity: 15, name: 'Smör', category: 'fett och olja', willysId: '101244260' },

  // --- Skafferi ---
  { id: 'olivolja', units: ['msk','tsk','g'], defaultQuantity: 1, name: 'Olivolja', category: 'fett och olja', willysId: '101290882' },
  { id: 'rapsolja', units: ['msk','tsk','g'], defaultQuantity: 1, name: 'Rapsolja', category: 'fett och olja', willysId: '101302959' },
  { id: 'ris', units: ['dl','g'], defaultQuantity: 1, name: 'Ris, långkornigt', category: 'spannmål', willysId: '101254022', aliases: ['ris'] },
  { id: 'pasta', units: ['g','dl'], defaultQuantity: 100, name: 'Pasta, torkad', category: 'spannmål', willysId: '101548683' },
  { id: 'havregryn', units: ['dl','g'], defaultQuantity: 1, name: 'Havregryn', category: 'spannmål', willysId: '101833307' },
  { id: 'roda-linser', units: ['dl','g'], defaultQuantity: 2, name: 'Röda linser', category: 'baljväxter', willysId: '101543074', aliases: ['linser'] },
  { id: 'kikartor', units: ['g','dl'], defaultQuantity: 240, name: 'Kikärtor', category: 'baljväxter', willysId: '101281323' },
  { id: 'kokosmjolk', units: ['g','dl'], defaultQuantity: 250, name: 'Kokosmjölk', category: 'skafferi', slvId: 1590 },
  { id: 'mandel', units: ['g','dl'], defaultQuantity: 30, name: 'Mandel', category: 'nötter och frön', willysId: '101325486' },
  { id: 'honung', units: ['msk','tsk','g'], defaultQuantity: 1, name: 'Honung', category: 'skafferi', willysId: '101215222' },

  // --- Kryddor ---
  { id: 'salt', units: ['tsk','krm','msk','g'], defaultQuantity: 1, name: 'Salt', category: 'kryddor', slvId: 1975 },
  { id: 'svartpeppar', units: ['krm','tsk','g'], defaultQuantity: 1, name: 'Svartpeppar', category: 'kryddor', fdcId: 170931, aliases: ['peppar'] },
  { id: 'spiskummin', units: ['tsk','msk','krm','g'], defaultQuantity: 1, name: 'Spiskummin', category: 'kryddor', slvId: 7199 },
  { id: 'malen-koriander', units: ['tsk','msk','krm','g'], defaultQuantity: 1, name: 'Malen koriander', category: 'kryddor', slvId: 7197 },
  { id: 'gurkmeja', units: ['tsk','krm','g'], defaultQuantity: 1, name: 'Gurkmeja', category: 'kryddor', slvId: 7198 },
  { id: 'paprikapulver', units: ['tsk','msk','g'], defaultQuantity: 1, name: 'Paprikapulver', category: 'kryddor', fdcId: 171329 },
  { id: 'chiliflakes', units: ['tsk','krm','g'], defaultQuantity: 0.5, density: 0.36, densityNote: '~1,8 g per tsk krossad torkad chili (samma som USDA:s 1 tsp cayenne); flingorna är luftiga. Uppskattning.', name: 'Chiliflakes', category: 'kryddor', fdcId: 168570, aliases: ['chiliflingor', 'krossad chili'], notes: 'Torkad stark chili (USDA 168570); Kockens Chili Flakes har ingen näringsdeklaration hos Willys.' },
  { id: 'cayennepeppar', units: ['krm','tsk','g'], defaultQuantity: 1, name: 'Cayennepeppar', category: 'kryddor', fdcId: 170932, aliases: ['chili'] },
  { id: 'kanel', units: ['tsk','krm','g'], defaultQuantity: 1, name: 'Kanel', category: 'kryddor', slvId: 2306 },
  { id: 'vitlokspulver', units: ['tsk','krm','g'], defaultQuantity: 1, name: 'Vitlökspulver', category: 'kryddor', fdcId: 171325 },
  { id: 'lokpulver', units: ['tsk','krm','g'], defaultQuantity: 1, name: 'Lökpulver', category: 'kryddor', fdcId: 171327 },
  { id: 'basilika-torkad', units: ['tsk','krm','g'], defaultQuantity: 1, name: 'Basilika, torkad', category: 'kryddor', fdcId: 171317, aliases: ['torkad basilika'] },
  { id: 'malen-ingefara', units: ['tsk','krm','g'], defaultQuantity: 1, name: 'Malen ingefära', category: 'kryddor', fdcId: 170926, aliases: ['torkad ingefära'] },
  { id: 'vitpeppar', units: ['krm','tsk','g'], defaultQuantity: 1, name: 'Vitpeppar', category: 'kryddor', fdcId: 170933 },
  { id: 'appelcidervinager', units: ['msk','tsk','dl'], defaultQuantity: 1, name: 'Äppelcidervinäger', category: 'skafferi', fdcId: 173469 },
  { id: 'farsk-koriander', units: ['g'], defaultQuantity: 10, name: 'Färsk koriander', category: 'kryddor', slvId: 7193, aliases: ['koriander'] },
  { id: 'dill', units: ['g'], defaultQuantity: 10, name: 'Dill', category: 'kryddor', slvId: 377 },
]

/** `-- <id> <id>`: only those, so nothing the user has removed comes back with them. */
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const refresh = process.argv.includes('--refresh')

let created = 0
let kept = 0
const failed: string[] = []

console.log(`\n${SEEDS.length} ingredienser att gå igenom${refresh ? ' (--refresh)' : ''}...\n`)

for (const seed of SEEDS.filter((s) => only.length === 0 || only.includes(s.id!))) {
  try {
    const { entry, created: isNew } = await resolveIntoPantry({ ...seed, refresh })
    if (isNew || refresh) {
      created += isNew ? 1 : 0
      console.log(
        `  ${isNew ? '+' : '~'} ${entry.name.padEnd(28)} ${String(entry.per100g.kcal).padStart(6)} kcal/100 g` +
          `  ${entry.portions.length} portioner  ${entry.kind ?? 'ingen sort (kind)'}`,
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
