import type { Kitchen } from '../../kitchen.ts'
import { MARK } from './mark.ts'
import { wordAlone } from '../ordform.ts'
import { cutsIn, span } from './styck.ts'

const minutes = (t: readonly [number, number]) => `${span(t)} minuti`
const one = (word: string) => wordAlone(word, 'it')
const WORDS: Readonly<Record<string, string>> = { sala: 'sale', salare: 'sale', salata: 'sale', salato: 'sale', pepa: one('pepe'), pepare: one('pepe'), imburra: one('burro'), imburrare: one('burro'), zucchera: one('zucchero'), tuorlo: one('uova'), tuorli: one('uova'), albume: one('uova'), albumi: one('uova') }
const known = (the: string) => ({ the, with: `con ${the}`, on: `su ${MARK}${the}` })
const BREADS: readonly (readonly [RegExp, string])[] = [
  [/tortilla|piadin/i, 'le tortillas'], [/baguette/i, 'la baguette'], [/ciabatta/i, 'la ciabatta'], [/focaccia/i, 'la focaccia'], [/naan/i, 'il pane naan'], [/pita/i, 'il pane pita'], [/panin/i, 'i panini'],
]
/** "di il riso" is "del riso". */
const TOGETHER: Readonly<Record<string, string>> = { di: 'del', a: 'al', da: 'dal', in: 'nel', su: 'sul' }
const ARTICLE: Readonly<Record<string, (stem: string) => string>> = {
  il: (s) => `${s} `, lo: (s) => `${s}lo `, la: (s) => `${s}la `, i: (s) => `${s.slice(0, -1)}i `, gli: (s) => `${s.slice(0, -1)}gli `, le: (s) => `${s}le `, 'l’': (s) => `${s}l’`,
}

export const IT: Kitchen = {
  cuts: cutsIn(
    'it',
    {
      minutes,
      hours: (t) => `${span(t)} ore`,
      air: (degrees, time) => `${degrees} °C per ${time}`,
      pieces: (the) => `Taglia ${the} a bocconcini.`,
      strips: (the) => `Taglia ${the} a striscioline.`,
      dice: (the) => `Taglia ${the} a pezzi di 3 cm.`,
    },
    [
      ['thighBoneless', 'Sovracosce di pollo disossate', /^sovracosc[ea].*(disossat|senza osso)/i, 'le sovracosce', { many: true }],
      ['thigh', 'Sovracosce di pollo', /^sovracosc[ea]/i, 'le sovracosce', { many: true }],
      ['breast', 'Petto di pollo', /^(petto|filetti|fettine|bocconcini) di pollo/i, 'il petto di pollo', { it: 'lo' }],
      ['drumstick', 'Fusi di pollo', /^(fusi|fusello|fuselli) di pollo/i, 'i fusi di pollo', { many: true }],
      ['wing', 'Alette di pollo', /^al(ette|i|etta) di pollo/i, 'le alette', { many: true }],
      ['leg', 'Cosce di pollo', /^cosc(e|ia) di pollo/i, 'le cosce di pollo', { many: true }],
      ['turkey', 'Fesa di tacchino', /^(fesa|petto|fettine) di tacchino/i, 'il tacchino', { it: 'lo' }],
      ['tenderloin', 'Filetto di maiale', /^filetto di maiale/i, 'il filetto di maiale', { it: 'lo' }],
      ['chop', 'Braciole di maiale', /^(bracio(le|la)|fettine|lonza|arista|costolette) di maiale|^lonza|^arista/i, 'il maiale', { it: 'lo' }],
      ['steak', 'Bistecca di manzo', /^(bistecc(a|he)|controfiletto|entrec[oô]te|costata|filetto di manzo|tagliata|scamone|fettine di manzo)/i, 'la bistecca', { it: 'la' }],
      ['beefStrips', 'Straccetti di manzo', /^straccetti/i, 'il manzo', { it: 'lo' }],
      ['dicedBeef', 'Spezzatino di manzo', /^spezzatino di (manzo|bovino|vitello)/i, 'il manzo', { it: 'lo' }],
      ['dicedPork', 'Spezzatino di maiale', /^spezzatino di maiale/i, 'il maiale', { it: 'lo' }],
      ['dicedLamb', 'Spezzatino di agnello', /^spezzatino di agnello/i, 'l’agnello', { it: 'lo' }],
      ['braising', 'Cappello del prete', /^(cappello del prete|muscolo|reale|guancia|biancostato|polpa di manzo|arrosto di manzo)/i, 'il manzo', { it: 'lo' }],
      ['brisket', 'Punta di petto di manzo', /^punta di petto/i, 'la punta di petto', { it: 'la' }],
      ['porkShoulder', 'Spalla di maiale', /^(spalla|coppa|capocollo|pancia) di maiale/i, 'il maiale', { it: 'lo' }],
      ['lambShoulder', 'Spalla di agnello', /^(spalla|cosciotto|coscia) d(i |['’])agnello/i, 'l’agnello', { it: 'lo' }],
    ],
  ),
  degrees: ' °C',
  meat: { the: 'la carne', it: 'la', them: 'li' },
  heads: { Kyckling: 'pollo', 'Kyckling med ben': 'pollo', Fläsk: 'maiale', Nöt: 'manzo', Lamm: 'agnello' },
  join: (text) =>
    text.replace(new RegExp(`(?<!\\p{L})(di|a|da|in|su|Di|A|Da|In|Su) ${MARK}(il |lo |la |i |gli |le |l’)`, 'gu'), (_, small: string, article: string) => {
      const made = ARTICLE[article.trim()]!(TOGETHER[small.toLowerCase()]!)
      return small[0] === small[0]!.toUpperCase() ? made[0]!.toUpperCase() + made.slice(1) : made
    }),
  side: {
    kinds: [
      [/noodles?|udon|soba|ramen|spaghetti di (riso|soia)|vermicelli di/i, 'nudlar'],
      [/patat[ae]/i, 'potatis'],
      [/(^|[^\p{L}])riso($|[^\p{L}])/iu, 'ris'],
      [/(^|[^\p{L}])pan(e|ini|ino)($|[^\p{L}])|ciabatta|baguette|tortilla|piadin|focaccia|naan|pita/iu, 'matbrod'],
    ],
    sweet: /patat[ae] dolc[ei]|patat[ae] american[ae]/i,
    eaten: (kind, name) =>
      known(
        kind === 'pasta' ? 'la pasta'
        : kind === 'nudlar' ? 'i noodles'
        : kind === 'ris' ? 'il riso'
        : kind === 'potatis' ? (/dolc|american/i.test(name) ? 'le patate dolci' : 'le patate')
        : (BREADS.find(([re]) => re.test(name))?.[1] ?? 'il pane'),
      ),
    none: 'il contorno',
    water: 'd’acqua',
    pastaWater: 'd’acqua della pasta',
    savesWater: /acqua (della pasta|di cottura)/i,
  },
  steps: {
    pasta: (t) => (t ? `Porta a ebollizione l’acqua della pasta e cuoci la pasta per ${minutes(t)}.` : 'Porta a ebollizione l’acqua della pasta e cuoci la pasta come indicato sulla confezione.'),
    saveWater: 'Tieni da parte un po’ d’acqua di cottura.',
    noodles: (t) => `Cuoci i noodles ${t ? `per ${minutes(t)}` : 'come indicato sulla confezione'} e scolali.`,
    rice: (t) => (t ? `Cuoci il riso, coperto e a fuoco basso, per ${minutes(t)}.` : 'Cuoci il riso come indicato sulla confezione.'),
    potatoes: (the, n) => `Pela ${the}, tagliale a pezzi regolari e lessale in acqua salata finché sono tenere, circa ${n} minuti.`,
    tortillas: 'Scalda le tortillas in una padella asciutta o nel microonde.',
    bread: (the, t) => `Scalda ${the} in forno come indicato sulla confezione, ${minutes(t)}.`,
    topping: (text) => ` e completa con ${text}`,
    plateUp: (dish, topping) => `Servi ${dish}${topping}.`,
    servedWith: (eaten) => `Accompagna ${eaten.with}.`,
    divide: (topping) => `Dividi nei piatti${topping}.`,
    layUp: (the) => `Disponi ${the} nei piatti.`,
    spoonOver: (dish, topping) => `Versa sopra ${dish}${topping}.`,
    meanwhile: 'Nel frattempo',
    withLeft: (n) => `Quando mancano circa ${n} minuti`,
  },
  needs: {
    describing: new Set('fresco fresca freschi fresche secco secca secchi secche macinato macinata grande grandi piccolo piccola medio media rosso rossa rossi rosse bianco bianca nero nera neri nere verde verdi giallo gialla scuro chiaro intero intera interi tritato tritata pelato pelata surgelato surgelati dolce dolci piccante delicato basso leggero leggera light vergine extra extravergine oliva lungo grattugiato grattugiata con senza misto mista polvere cubetti fette'.split(' ').map(one)),
    single: (word) => WORDS[word] ?? one(word),
    water: /acqua (della pasta|di cottura|bollente|salata)/gi,
    season: /(?<!\p{L})(condisci|insaporisci|regola di sale|aggiusta di sale)(?!\p{L})(?! con)/iu,
    seasoning: ['sale', one('pepe')],
    meat: [one('carne')],
  },
  counted:
    /(?<![\d,.])(\d+(?:[.,/]\d+)?|\d*[½¼¾⅓⅔]|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|dodici)\s*(?:(?:-|–|a|o)\s*\d+\s*)?(?:(?!minut|or[ae]\b|second|cm|mm|grad)[a-zà-ÿ]+\s+)?(cucchia(?:io|i)|cucchiain[oi]|g|grammi|kg|ml|cl|dl|litr[oi]|uov[ao]|tuorl[oi]|album[ei]|polpette|palline|hamburger|frittelle|crepes|crêpes|porzioni|piatti|ciotole|filetti|cosce|alette|spiedini|involtini|tortillas|piadine|panini|spicchi)(?![a-zà-ÿ])/i,
  lighter: [
    ['Panna fresca', 'Panna da cucina light'], ['Panna da cucina', 'Panna da cucina light'], ['Mascarpone', 'Ricotta'], ['Formaggio spalmabile', 'Formaggio spalmabile light'], ['Maionese', 'Maionese light'], ['Latte di cocco', 'Latte di cocco light'],
  ],
  milk: 'Latte parzialmente scremato',
  creams: ['Panna fresca', 'Panna da cucina', 'Panna da cucina light'],
  thickens: /farina|maizena|amido|fecola/i,
  sour: /pomodor|(?<!\p{L})vino|aceto|limone|lime/iu,
  change: {
    MINCE: ['Macinato misto', 'Macinato di manzo', 'Macinato di maiale', 'Macinato di pollo', 'Macinato di tacchino'],
    QUICK: ['Petto di pollo', 'Sovracosce di pollo disossate', 'Filetto di maiale', 'Bistecca di manzo'],
    SLOW: ['Cappello del prete', 'Spezzatino di maiale', 'Spezzatino di agnello', 'Sovracosce di pollo disossate'],
  },
  stew: /spezzatino|stufat|brasat|umido|zuppa|minestr|curry|bolognese|ragù|(^|\s)chili($|\s)|goulash|gulasch|cacciatora|ossobuco|peposo/i,
  isItsBase: /gratin|lasagn|risotto|paella|zuppa|minestr|vellutata|carbonara|insalata|pizza|panino|tramezzin|ramen|wok|bolognese|pasta|spaghetti|penne|tagliatelle|noodles|gnocchi|riso|patate|parmigiana/,
  dinner: /carne|pollo|tacchino|manzo|vitello|maiale|agnello|pesce|salmone|salsiccia|polpett|spezzatino/,
  baking: {
    surely: /\btorta(?! salata| rustica| di (?:patate|zucchine|verdure|riso salat|spinaci|carciofi))|tortina|ciambell|muffin|cupcake|brownie|biscott|cookie|cheesecake|tiramisu|panna ?cotta|crostata(?! salata)|plumcake(?! salat)|mousse|budino|semifreddo|gelato|sorbetto|granita|cantucci|amaretti|frollini|cannoli|bigne|profiterole|pandoro|panettone|colomba|cornett[oi]|croissant|bombolon|krapfen|frittelle di mele|castagnole|chiacchiere|struffoli|zeppole|meringh|tartufi|cioccolatini|dolce|dessert|crema pasticcera|marmellata|confettura|composta|\bpane (?:fatto|integrale|casereccio|bianco|al latte|di semola|in cassetta)|\bpane$|pan di spagna|pan brioche|focaccia(?! farcita| ripiena)|ciabatta|grissini|lievito madre|waffle|scones|crumble|strudel di mele|salame di cioccolato|zabaione/,
    perhaps: /pane|panini|torta|barrette|palline|ciambelle|brioche|strudel/,
    dish: /frittata|omelette|pancake|crepes?|pizza|torta salata|quiche|zuppa|minestr|insalata|salsa|sugo|sandwich|tramezzin|toast|bruschett|hamburger|curry|risotto|lasagn|gnocchi|polpett|porridge|piadin|parmigiana|vellutata/,
    meat: /carne|pollo|tacchino|manzo|vitello|maiale|agnello|pesce|salmone|tonno|gamber|merluzzo|salsiccia|prosciutto|pancetta|speck|bistecca|macinato/,
    sweet: /zucchero|sciroppo|miele|cioccolat|cacao|marmellata|confettura|marzapane|pasta di mandorle|caramello|latte condensato|nutella/,
    flour: /farina|fiocchi|cocco (?:rape|grattugiato)|semola|biscott|amido|fecola|maizena/,
    counted: /(\d+)(?:\s*(?:[-–ao])\s*\d+)?\s*(?:(?:piccol[ei]|grandi|uguali)\s+)*(\p{L}*(?:palline|muffin|cupcake|biscotti|panini|ciambelle|cornetti|bignè|frittelle|bomboloni|pezzi|fette|barrette|quadrati|porzioni))(?!\p{L})/giu,
    cutOut: /pezzi|fette|barrette|quadrati/i,
    pieces: /muffin|cupcake|biscott|cookie|cantucci|amaretti|frollini|cannoli|bigne|cornett|croissant|bombolon|krapfen|frittelle|castagnole|struffoli|zeppole|meringh|tartufi|cioccolatini|panini|waffle|scones|tortine|grissini/,
    slices: /torta|crostata|pane|brownie|cheesecake|plumcake|focaccia|ciabatta|strudel|panettone|pandoro|colomba|barrette|ciambellone|salame di cioccolato/,
  },
}
