import type { Kitchen } from '../../kitchen.ts'
import { MARK } from './mark.ts'
import { wordAlone } from '../ordform.ts'
import { cutsIn, span } from './styck.ts'

const minutes = (t: readonly [number, number]) => `${span(t)} minutes`
const one = (word: string) => wordAlone(word, 'fr')
const WORDS: Readonly<Record<string, string>> = { salez: 'sel', saler: 'sel', salé: 'sel', salée: 'sel', poivrez: 'poivre', poivrer: 'poivre', beurrez: 'beurre', beurrer: 'beurre', sucrez: 'sucre', sucrer: 'sucre' }
const known = (the: string) => ({ the, with: `avec ${the}`, on: `sur ${the}` })
const BREADS: readonly (readonly [RegExp, string])[] = [
  [/tortilla/i, 'les tortillas'], [/baguette/i, 'la baguette'], [/ciabatta/i, 'la ciabatta'], [/focaccia/i, 'la focaccia'], [/naan/i, 'les naans'], [/pita/i, 'les pains pita'], [/petits? pains?/i, 'les petits pains'],
]

export const FR: Kitchen = {
  cuts: cutsIn(
    'fr',
    {
      minutes,
      hours: (t) => `${span(t)} heures`,
      air: (degrees, time) => `${degrees} °C pendant ${time}`,
      pieces: (the) => `Coupez ${the} en petits morceaux.`,
      strips: (the) => `Coupez ${the} en fines lanières.`,
      dice: (the) => `Coupez ${the} en morceaux de 3 cm.`,
    },
    [
      ['thighBoneless', 'Hauts de cuisse de poulet désossés', /^hauts? de cuisses? de poulet.*(désoss|sans os)/i, 'les hauts de cuisse de poulet', { many: true }],
      ['thigh', 'Hauts de cuisse de poulet', /^hauts? de cuisses? de poulet/i, 'les hauts de cuisse de poulet', { many: true }],
      ['breast', 'Blanc de poulet', /^(blancs?|filets?|escalopes?|aiguillettes?) de poulet/i, 'le blanc de poulet', { it: 'le' }],
      ['drumstick', 'Pilons de poulet', /^pilons? de poulet/i, 'les pilons de poulet', { many: true }],
      ['wing', 'Ailes de poulet', /^(ailes?|ailerons?|manchons?) de poulet/i, 'les ailes de poulet', { many: true }],
      ['leg', 'Cuisses de poulet', /^cuisses? de poulet/i, 'les cuisses de poulet', { many: true }],
      ['turkey', 'Escalope de dinde', /^(escalopes?|blancs?|filets?) de dinde/i, 'l’escalope de dinde', { it: 'la' }],
      ['tenderloin', 'Filet mignon de porc', /^filets? mignons?( de porc)?/i, 'le filet mignon', { it: 'le' }],
      ['chop', 'Côtes de porc', /^(côtes?|côtelettes?|échines? en tranches|escalopes?) de porc/i, 'le porc', { it: 'le' }],
      ['steak', 'Faux-filet', /^(faux-filet|entrecôte|rumsteck|steak(?! haché)|bavette|onglet|pavé de (bœuf|rumsteck)|filet de bœuf|tournedos)/i, 'le steak', { it: 'le' }],
      ['beefStrips', 'Émincé de bœuf', /^émincé de bœuf/i, 'le bœuf', { it: 'le' }],
      ['dicedBeef', 'Bœuf à bourguignon', /^(bœuf (à|pour) (bourguignon|braiser)|bourguignon)/i, 'le bœuf', { it: 'le' }],
      ['dicedPork', 'Sauté de porc', /^sauté de porc/i, 'le porc', { it: 'le' }],
      ['dicedLamb', 'Sauté d’agneau', /^sauté d['’]agneau/i, 'l’agneau', { it: 'le' }],
      ['braising', 'Paleron de bœuf', /^(paleron|macreuse|gîte|jarret|joue|collier|plat de côtes?)( de bœuf)?|^rôti de bœuf à braiser/i, 'le bœuf', { it: 'le' }],
      ['brisket', 'Poitrine de bœuf', /^poitrine de bœuf/i, 'la poitrine de bœuf', { it: 'la' }],
      ['porkShoulder', 'Épaule de porc', /^(épaule|échine|palette) de porc|^rôti de porc/i, 'le porc', { it: 'le' }],
      ['lambShoulder', 'Épaule d’agneau', /^(épaule|gigot|souris|collier) d['’]agneau/i, 'l’agneau', { it: 'le' }],
    ],
  ),
  degrees: ' °C',
  meat: { the: 'la viande', it: 'la', them: 'les' },
  heads: { Kyckling: 'poulet', 'Kyckling med ben': 'poulet', Fläsk: 'porc', Nöt: 'bœuf', Lamm: 'agneau' },
  join: (text) =>
    text
      .replace(new RegExp(`(?<!\\p{L})(d|D)e ${MARK}le `, 'gu'), '$1u ')
      .replace(new RegExp(`(?<!\\p{L})(d|D)e ${MARK}les `, 'gu'), '$1es ')
      .replace(new RegExp(`(?<!\\p{L})à ${MARK}le `, 'gu'), 'au ')
      .replace(new RegExp(`(?<!\\p{L})à ${MARK}les `, 'gu'), 'aux ')
      .replace(/(?<!\p{L})(d)e agneau/giu, '$1’agneau')
      .replace(/(?<!\p{L})d[’'](poulet|porc|bœuf)/giu, 'de $1'),
  side: {
    kinds: [
      [/nouille|vermicelle|udon|soba|ramen/i, 'nudlar'],
      [/pommes? de terre|patates? douces?/i, 'potatis'],
      [/(^|[^\p{L}])riz($|[^\p{L}])/iu, 'ris'],
      [/pain|ciabatta|baguette|tortilla|focaccia|naan|pita/i, 'matbrod'],
    ],
    sweet: /patates? douces?/i,
    eaten: (kind, name) =>
      known(
        kind === 'pasta' ? 'les pâtes'
        : kind === 'nudlar' ? 'les nouilles'
        : kind === 'ris' ? 'le riz'
        : kind === 'potatis' ? (/patates? douces?/i.test(name) ? 'les patates douces' : 'les pommes de terre')
        : (BREADS.find(([re]) => re.test(name))?.[1] ?? 'le pain'),
      ),
    none: 'l’accompagnement',
    water: 'd’eau',
    pastaWater: 'd’eau de cuisson',
    savesWater: /eau (de cuisson|des pâtes)/i,
  },
  steps: {
    pasta: (t) => (t ? `Portez l’eau des pâtes à ébullition et faites cuire les pâtes ${minutes(t)}.` : 'Portez l’eau des pâtes à ébullition et faites cuire les pâtes comme indiqué sur le paquet.'),
    saveWater: 'Gardez un peu d’eau de cuisson.',
    noodles: (t) => `Faites cuire les nouilles ${t ? minutes(t) : 'comme indiqué sur le paquet'}, puis égouttez-les.`,
    rice: (t) => (t ? `Faites cuire le riz à couvert et à feu doux ${minutes(t)}.` : 'Faites cuire le riz comme indiqué sur le paquet.'),
    potatoes: (the, n) => `Épluchez ${the}, coupez-les en morceaux réguliers et faites-les cuire dans de l’eau salée jusqu’à ce qu’elles soient tendres, environ ${n} minutes.`,
    tortillas: 'Réchauffez les tortillas dans une poêle sans matière grasse ou au micro-ondes.',
    bread: (the, t) => `Réchauffez ${the} au four comme indiqué sur le paquet, ${minutes(t)}.`,
    topping: (text) => ` et terminez avec ${text}`,
    plateUp: (dish, topping) => `Servez ${dish}${topping}.`,
    servedWith: (eaten) => `Servez ${eaten.with}.`,
    divide: (topping) => `Répartissez dans les assiettes${topping}.`,
    layUp: (the) => `Disposez ${the} dans les assiettes.`,
    spoonOver: (dish, topping) => `Versez ${dish} par-dessus${topping}.`,
    meanwhile: 'Pendant ce temps',
    withLeft: (n) => `Quand il reste environ ${n} minutes`,
  },
  needs: {
    describing: new Set('frais fraîche fraîches séché séchée séchés séchées moulu moulue grand grande gros grosse petit petite moyen moyenne rouge blanc blanche noir noire vert verte jaune brun brune foncé clair entier entière haché hachée concassé concassées pelé pelée pelées surgelé surgelés doux douce fort forte allégé allégée léger légère extra vierge long râpé râpée avec sans des les pour dés cube cubes tranche tranches poudre'.split(' ').map(one)),
    single: (word) => WORDS[word] ?? one(word),
    water: /eau (de cuisson|des pâtes|bouillante|salée)( salée)?/gi,
    season: /(?<!\p{L})assaisonne(z|r)(?!\p{L})(?! (de|avec))/iu,
    seasoning: ['sel', one('poivre')],
    meat: [one('viande')],
  },
  counted:
    /(?<![\d,.])(\d+(?:[.,/]\d+)?|\d*[½¼¾⅓⅔]|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze)\s*(?:(?:-|–|à|ou)\s*\d+\s*)?(?:(?!minute|heure|seconde|cm|mm|degré)[a-zà-ÿœ]+\s+)?(c\. à s\.|c\. à c\.|cuillères?|cuillerées?|g|grammes|kg|ml|cl|dl|litres?|œufs?|jaunes|blancs|boulettes|boules|steaks|burgers|crêpes|galettes|portions|parts|assiettes|bols|filets|cuisses|pilons|ailes|brochettes|rouleaux|wraps|tortillas|petits pains|gousses)(?![a-zà-ÿœ])/i,
  lighter: [
    ['Crème liquide entière', 'Crème liquide légère'], ['Crème fraîche', 'Crème fraîche légère'], ['Fromage frais', 'Fromage frais léger'], ['Mayonnaise', 'Mayonnaise légère'], ['Lait de coco', 'Lait de coco léger'],
  ],
  milk: 'Lait demi-écrémé',
  creams: ['Crème liquide entière', 'Crème liquide légère'],
  thickens: /farine|maïzena|fécule/i,
  sour: /tomat|(?<!\p{L})vin(?!\p{L})|vinaigre|citron/iu,
  change: {
    MINCE: ['Bœuf haché', 'Porc haché', 'Poulet haché', 'Dinde hachée', 'Agneau haché'],
    QUICK: ['Blanc de poulet', 'Hauts de cuisse de poulet désossés', 'Filet mignon de porc', 'Faux-filet'],
    SLOW: ['Paleron de bœuf', 'Sauté de porc', 'Sauté d’agneau', 'Hauts de cuisse de poulet désossés'],
  },
  stew: /ragoût|ragout|mijoté|bourguignon|blanquette|daube|pot-au-feu|navarin|goulash|soupe|curry|cari|tajine|bolognaise|(^|\s)chili($|\s)|cassoulet|sauté d|coq au vin|estouffade/i,
  isItsBase: /gratin|lasagne|risotto|paella|soupe|veloute|carbonara|salade|pizza|sandwich|croque|ramen|wok|bolognaise|pates|spaghetti|tagliatelle|nouilles|gnocchi|parmentier|riz saute|riz cantonais|couscous|tartiflette|quiche/,
  dinner: /viande|poulet|dinde|boeuf|porc|agneau|veau|poisson|saumon|saucisse|boulettes|ragout|gratin/,
  baking: {
    surely: /gateau|muffin|cupcake|brownie|cookie|biscuit|sable|madeleine|financier|macaron|cheesecake|tiramisu|panna ?cotta|mousse au|mousse de (?!canard|foie|saumon|thon)|creme brulee|creme caramel|creme dessert|\bflan\b(?!.*(?:legume|courgette))|clafoutis(?!.*(?:tomate|courgette))|crumble(?!.*(?:courgette|tomate|legume))|tarte (?:au|aux|a la|tatin)\b.*(?:pomme(?!s? de terre)|poire|citron|fraise|framboise|chocolat|abricot|prune|rhubarbe|myrtille|cerise|noix|sucre|fruit|peche)|tarte tatin|fondant|moelleux|eclair|profiterole|chou a la creme|brioche|croissant|pain au|pain perdu brioche|pain de mie|pain maison|pain complet|pain de campagne|\bbaguette\b(?! garnie| au jambon)|focaccia|ciabatta|pain d epices|gaufre|beignet|churro|meringue|sorbet|\bglace\b|compote|confiture|dessert|quatre quarts|far breton|galette des rois|buche de noel|truffe|financier|cannele|scones|donut|roule a la confiture/,
    perhaps: /tarte|pain|cake|barres?|boules?|gateau|brioche|flan/,
    dish: /crepe|galette de sarrasin|omelette|pizza|quiche|gratin|soupe|veloute|salade|sauce|sandwich|croque|burger|curry|tarte flambee|cake au|cake sale|pain perdu|porridge|tartine|toast|vinaigrette|puree|risotto|gnocchi/,
    meat: /viande|poulet|dinde|boeuf|porc|agneau|veau|poisson|saumon|thon|crevette|saucisse|jambon|lardon|chorizo|canard|steak/,
    sweet: /sucre|sirop|miel|chocolat|cacao|confiture|pate d amande|nougat|caramel|lait concentre/,
    flour: /farine|flocon|noix de coco rapee|semoule|biscuit|maizena|fecule/,
    counted: /(\d+)(?:\s*(?:[-–à]|ou)\s*\d+)?\s*(?:(?:petites?|petits|grandes?|grosses?|belles?)\s+)*(\p{L}*(?:boules|pâtons|muffins|cupcakes|cookies|biscuits|sablés|madeleines|petits pains|pains|crêpes|gaufres|beignets|choux|parts|morceaux|tranches|barres|carrés))(?!\p{L})/giu,
    cutOut: /parts|morceaux|tranches|barres|carrés/i,
    pieces: /muffin|cupcake|cookie|biscuit|sable|madeleine|financier|macaron|croissant|petits pains|gaufre|beignet|churro|meringue|truffe|cannele|eclair|chouquette|scones|donut|profiterole/,
    slices: /gateau|tarte|pain|brownie|cheesecake|brioche|cake|focaccia|baguette|barres?|fondant|quatre quarts|flan|far breton|buche|galette/,
  },
}
