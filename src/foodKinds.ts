/**
 * Which kind of food a thing is, by its name alone: for a recipe's line nobody has filed, and for the
 * user's own vara. It decides the aisle it stands under, so a miss is a nuisance and not an error.
 */

import { goodCalled, goodWithin } from './goods.ts'
import { isSwedish, say } from './language.ts'
import { plain } from './rough.ts'

/** Meat by name. */
export const MEAT = /(?:^| )(?:not|biff|entrecote|oxfile|rostas|gris|flask|kalv|lamm|kyckling|kalkon|anka|alg|ren|vildsvin|korv|bacon|skinka)(?!buljong|fond|krydd|ost|ter|brod|er)/

/** Fish and shellfish by name. */
export const FISH = /(?:^| )(?:vit )?(?:fisk(?!sas|buljong|fond)|torsk|lax(?!eringsm)|sej|kolja|flundra|rodspatta|spatta|gos|abborre|gadda|sill|stromming|makrill|tonfisk|rak(?:a|or)|kraft(?:a|or|stjart)|(?:bla|pilgrims)?muss(?:la|lor)|havskraft|hummer|krabba|blackfisk)/

const FRUIT = /(?:^| )(?:apple|applen|paron|banan|apelsin|citron(?!gras|peppar|meliss|syra)|lime|mango|ananas|avokado|kiwi|druv|melon|plommon|persika|nektarin|granatapple|fikon|\w*bar\b)/
const GREEN =
  /(?:^| )(?:citrongras|\w*lok\b|\w*lokar\b|morot|morotter|palsternack|rotselleri|selleri|\w*kal\b|kalrot|rodbet|radis|gurka|tomat(?!pure|sas|ketchup)|\w*tomater?\b|paprika(?!pulver|krydd)|\w*chili\b|zucchini|squash|pumpa|aubergine|sparris|broccoli|spenat|sallad|ruccola|mangold|fankal|purjo|\w*svamp|champinjon|kantarell|karljohan|bonor|haricot|sockerart|arter|majskolv|jordartskock|kronartskock|ingefara|pepparrot|pak choi|grodd|bambuskott|farsk|persilja|basilika|koriander|dill|graslok|mynta|timjan|rosmarin|salvia|dragon|korvel)/
const DAIRY = /(?:^| )(?:\w*mjolk\b(?<!kokosmjolk)|\w*gradde\b|\w*ost\b|yoghurt|fil\b|kvarg|kesella|creme fraiche|graddfil|smetana|mascarpone|ricotta|mozzarella|burrata|halloumi|feta|parmesan|pecorino|labneh)/
const SPICE = /(?:^| )(?:\w*(?:peppar|krydda|kryddmix)\b|kummin|spiskummin|kanel|kardemumma|nejlik|muskot|gurkmeja|curry\b|saffran|lagerblad|stjarnanis|anis|sumak|zaatar|paprikapulver|chilipulver|vanilj)/
const GRAIN = /(?:^| )(?:\w*mjol\b(?<!potatismjol)|\w*gryn\b|\w*flingor\b|\w*pasta\b|spaghetti|nudlar|\w*ris\b|couscous|bulgur|quinoa|\w*brod\b|baguette|tortilla)/

const KINDS: readonly (readonly [RegExp, string])[] = [
  [/(?:^| )(?:torkad|torkade|malen|malet)\b/, 'kryddor'], [FISH, 'fisk'], [MEAT, 'kött'], [SPICE, 'kryddor'], [FRUIT, 'frukt'], [GREEN, 'grönsaker'], [DAIRY, 'mejeri'], [GRAIN, 'spannmål'],
]

export const kindByName = (name: string): string =>
  (isSwedish() ? KINDS.find(([re]) => re.test(plain(name)))?.[1] : (goodCalled(name) ?? goodWithin(name))?.category) ?? 'skafferi'

/** The kinds as the user is asked: "Var i butiken?" */
export const KIND_NAMES = (): readonly (readonly [string, string])[] => [
  ['grönsaker', say('Grönsaker och örter')], ['frukt', say('Frukt och bär')], ['kött', say('Kött och chark')], ['fisk', say('Fisk och skaldjur')], ['mejeri', say('Mejeri')], ['ägg', say('Ägg')],
  ['spannmål', say('Bröd, pasta, ris och mjöl')], ['baljväxter', say('Bönor och linser')], ['nötter och frön', say('Nötter och frön')], ['fett och olja', say('Smör, olja och majonnäs')], ['kryddor', say('Kryddor')], ['skafferi', say('Skafferi och annat')],
]
