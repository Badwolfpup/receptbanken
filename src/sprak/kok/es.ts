import type { Kitchen } from '../../kitchen.ts'
import { MARK } from './mark.ts'
import { wordAlone } from '../ordform.ts'
import { cutsIn, span } from './styck.ts'

const minutes = (t: readonly [number, number]) => `${span(t)} minutos`
const one = (word: string) => wordAlone(word, 'es')
const WORDS: Readonly<Record<string, string>> = { sala: 'sal', salar: 'sal', salada: 'sal', salado: 'sal', salpimienta: 'sal', salpimentar: 'sal', endulza: 'azucar' }
const known = (the: string) => ({ the, with: `con ${the}`, on: `sobre ${the}` })
const BREADS: readonly (readonly [RegExp, string])[] = [
  [/tortilla/i, 'las tortillas'], [/baguette|barra/i, 'la barra de pan'], [/chapata/i, 'la chapata'], [/focaccia/i, 'la focaccia'], [/naan/i, 'el pan naan'], [/pita/i, 'el pan de pita'], [/panecillo/i, 'los panecillos'],
]

export const ES: Kitchen = {
  cuts: cutsIn(
    'es',
    {
      minutes,
      hours: (t) => `${span(t)} horas`,
      air: (degrees, time) => `${degrees} °C durante ${time}`,
      pieces: (the) => `Corta ${the} en trozos pequeños.`,
      strips: (the) => `Corta ${the} en tiras finas.`,
      dice: (the) => `Corta ${the} en trozos de 3 cm.`,
    },
    [
      ['thighBoneless', 'Contramuslos de pollo deshuesados', /^contramuslos?( de pollo)?.*(deshuesad|sin hueso)/i, 'los contramuslos', { many: true }],
      ['thigh', 'Contramuslos de pollo', /^contramuslos?/i, 'los contramuslos', { many: true }],
      ['breast', 'Pechuga de pollo', /^(pechugas?|filetes?( de pechuga)?|solomillos?) de pollo/i, 'la pechuga de pollo', { it: 'la' }],
      ['drumstick', 'Jamoncitos de pollo', /^jamoncitos?/i, 'los jamoncitos', { many: true }],
      ['wing', 'Alitas de pollo', /^ali?tas?( de pollo)?/i, 'las alitas', { many: true }],
      ['leg', 'Muslos de pollo', /^(muslos?|cuartos traseros?|traseros?) de pollo/i, 'los muslos de pollo', { many: true }],
      ['turkey', 'Pechuga de pavo', /^(pechugas?|filetes?) de pavo/i, 'la pechuga de pavo', { it: 'la' }],
      ['tenderloin', 'Solomillo de cerdo', /^solomillos? de cerdo/i, 'el solomillo', { it: 'lo' }],
      ['chop', 'Chuletas de cerdo', /^(chuletas?|filetes?|cinta de lomo|lomo) de cerdo|^cinta de lomo/i, 'el cerdo', { it: 'lo' }],
      ['steak', 'Entrecot de ternera', /^(entrecot|chuletón|filetes? de (ternera|vaca|buey)|solomillo de (ternera|buey)|lomo bajo|bistec)/i, 'el filete', { it: 'lo' }],
      ['beefStrips', 'Tiras de ternera', /^tiras de ternera/i, 'la ternera', { it: 'la' }],
      ['dicedBeef', 'Ternera para guisar', /^(carne de )?ternera (para|de) guis/i, 'la ternera', { it: 'la' }],
      ['dicedPork', 'Magro de cerdo', /^(magro|cerdo para guisar)/i, 'el cerdo', { it: 'lo' }],
      ['dicedLamb', 'Cordero para guisar', /^cordero para guisar/i, 'el cordero', { it: 'lo' }],
      ['braising', 'Aguja de ternera', /^(aguja|morcillo|espaldilla|redondo|carrillada|jarrete|rabo|aleta)( de (ternera|vaca|buey))?/i, 'la ternera', { it: 'la' }],
      ['brisket', 'Falda de ternera', /^(falda|pecho) de ternera/i, 'la falda', { it: 'la' }],
      ['porkShoulder', 'Paleta de cerdo', /^(paleta|paletilla|aguja|cabezal?|cabecero|presa) (de cerdo|ibérica)/i, 'el cerdo', { it: 'lo' }],
      ['lambShoulder', 'Paletilla de cordero', /^(paletilla|pierna|espalda) de cordero/i, 'el cordero', { it: 'lo' }],
    ],
  ),
  degrees: ' °C',
  meat: { the: 'la carne', it: 'la', them: 'los' },
  heads: { Kyckling: 'pollo', 'Kyckling med ben': 'pollo', Fläsk: 'cerdo', Nöt: 'ternera', Lamm: 'cordero' },
  join: (text) => text.replace(new RegExp(`(?<!\\p{L})(de|a|De|A) ${MARK}el `, 'gu'), '$1l '),
  side: {
    kinds: [
      [/fideos? (chinos?|de arroz|orientales|udon|soba)|noodles?|udon|soba|ramen/i, 'nudlar'],
      [/patata|boniato|batata/i, 'potatis'],
      [/(^|[^\p{L}])arroz($|[^\p{L}])/iu, 'ris'],
      [/(^|[^\p{L}])pan($|[^\p{L}])|panecillo|chapata|baguette|barra|tortilla|focaccia|naan|pita/iu, 'matbrod'],
    ],
    sweet: /boniato|batata/i,
    eaten: (kind, name) =>
      known(
        kind === 'pasta' ? 'la pasta'
        : kind === 'nudlar' ? 'los fideos'
        : kind === 'ris' ? 'el arroz'
        : kind === 'potatis' ? (/boniato|batata/i.test(name) ? 'los boniatos' : 'las patatas')
        : (BREADS.find(([re]) => re.test(name))?.[1] ?? 'el pan'),
      ),
    none: 'el acompañamiento',
    water: 'de agua',
    pastaWater: 'del agua de la pasta',
    savesWater: /agua de (la pasta|cocción|la cocción)/i,
  },
  steps: {
    pasta: (t) => (t ? `Pon a hervir el agua de la pasta y cuece la pasta ${minutes(t)}.` : 'Pon a hervir el agua de la pasta y cuece la pasta según el paquete.'),
    saveWater: 'Guarda un poco del agua de cocción.',
    noodles: (t) => `Cuece los fideos ${t ? minutes(t) : 'según el paquete'} y escúrrelos.`,
    rice: (t) => (t ? `Pon el arroz a cocer tapado y a fuego lento ${minutes(t)}.` : 'Pon el arroz a cocer según el paquete.'),
    potatoes: (the, n) => {
      const [them, tender] = the.startsWith('los') ? ['los', 'tiernos'] : ['las', 'tiernas']
      return `Pela ${the}, córta${them} en trozos iguales y cuéce${them} en agua con sal hasta que estén ${tender}, unos ${n} minutos.`
    },
    tortillas: 'Calienta las tortillas en una sartén sin aceite o en el microondas.',
    bread: (the, t) => `Calienta ${the} en el horno según el paquete, ${minutes(t)}.`,
    topping: (text) => ` y termina con ${text}`,
    plateUp: (dish, topping) => `Sirve ${dish}${topping}.`,
    servedWith: (eaten) => `Acompaña ${eaten.with}.`,
    divide: (topping) => `Reparte en los platos${topping}.`,
    layUp: (the) => `Sirve ${the} en los platos.`,
    spoonOver: (dish, topping) => `Añade ${dish} por encima${topping}.`,
    meanwhile: 'Mientras tanto',
    withLeft: (n) => `Cuando queden unos ${n} minutos`,
  },
  needs: {
    describing: new Set('fresco fresca frescos frescas seco seca secos secas molido molida grande grandes pequeño pequeña mediano mediana rojo roja rojos rojas blanco blanca negro negra verde verdes amarillo amarilla moreno morena oscuro claro entero entera picado picada triturado troceado pelado pelados congelado congelados dulce picante suave bajo baja ligero ligera light virgen extra largo rallado rallada con sin las los para taco tacos dado dados lonchas polvo'.split(' ').map(one)),
    single: (word) => WORDS[word] ?? one(word),
    water: /agua (de (la )?(pasta|cocción)|hirviendo|con sal|salada)/gi,
    season: /(?<!\p{L})(sazona|salpimienta|salpimentar|sazonar)(?!\p{L})(?! con)/iu,
    seasoning: ['sal', one('pimienta')],
    meat: [one('carne')],
  },
  counted:
    /(?<![\d,.])(\d+(?:[.,/]\d+)?|\d*[½¼¾⅓⅔]|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce)\s*(?:(?:-|–|a|o)\s*\d+\s*)?(?:(?!minuto|hora|segundo|cm|mm|grado)[a-zà-ÿ]+\s+)?(cucharadas?|cucharaditas?|cdas?|cditas?|g|gramos|kg|ml|cl|dl|litros?|huevos?|yemas|claras|albóndigas|bolas|hamburguesas|tortitas|crepes|raciones|porciones|platos|cuencos|filetes|muslos|alitas|brochetas|pinchos|rollos|rollitos|tortillas|panecillos|dientes)(?![a-zà-ÿ])/i,
  lighter: [
    ['Nata para montar', 'Nata para cocinar'], ['Crème fraîche', 'Nata agria'], ['Queso crema', 'Queso crema light'], ['Mayonesa', 'Mayonesa light'], ['Leche de coco', 'Leche de coco light'],
  ],
  milk: 'Leche semidesnatada',
  creams: ['Nata para montar', 'Nata para cocinar'],
  thickens: /harina|maicena|fécula/i,
  sour: /tomate|(?<!\p{L})vino|vinagre|limón|lima(?!\p{L})/iu,
  change: {
    MINCE: ['Carne picada mixta', 'Carne picada de ternera', 'Carne picada de cerdo', 'Carne picada de pollo', 'Carne picada de pavo'],
    QUICK: ['Pechuga de pollo', 'Contramuslos de pollo deshuesados', 'Solomillo de cerdo', 'Entrecot de ternera'],
    SLOW: ['Aguja de ternera', 'Magro de cerdo', 'Cordero para guisar', 'Contramuslos de pollo deshuesados'],
  },
  stew: /guiso|guisad|estofad|cocido|potaje|sopa|caldereta|curry|boloñesa|(^|\s)chili($|\s)|goulash|ragú|marmitako|fabada|lentejas con|puchero|carrillada|rabo de toro/i,
  isItsBase: /gratinad|lasana|risotto|paella|sopa|crema de|carbonara|ensalada|pizza|sandwich|bocadillo|ramen|wok|bolonesa|pasta|macarrones|espaguetis|fideos|noodles|noquis|arroz|patatas|tortilla/,
  dinner: /carne|pollo|pavo|ternera|cerdo|cordero|pescado|salmon|salchicha|albondiga|guiso|estofado/,
  baking: {
    surely: /bizcocho|tarta(?!r)|\bpastel de (?!carne|pescado|atun|patata|verdura|pollo|cabracho)|magdalena|muffin|cupcake|brownie|galleta|cookie|cheesecake|tiramisu|panna ?cotta|\bflan\b|natillas|mousse|arroz con leche|crema catalana|torrija|churro|bunuelo|rosquilla|rosco|donut|polvoron|mantecado|turron|roscon|ensaimada|croissant|cruasan|palmera|hojaldre de (?:manzana|crema|chocolate)|helado|sorbete|granizado|postre|merengue|trufa|bombon|mermelada|compota|\bpan (?:de|casero|integral|rustico|blanco|brioche)\b(?! ajo)|brioche|focaccia|chapata casera|masa madre|gofre|scones|crumble|coulant|quesada|leche frita|bollo|suizo|napolitana/,
    perhaps: /pan\b|panecillo|coca|barrita|bolitas|rollo|pastel|empanadilla/,
    dish: /tortita|crepe|tortilla|pizza|empanada|quiche|croqueta|sopa|crema de (?!cacao|chocolate|limon)|ensalada|salsa|sandwich|bocadillo|tosta|tostada|hamburguesa|curry|paella|arroz(?! con leche)|gazpacho|pan con|pudin de|lasana|gachas|porridge/,
    meat: /carne|pollo|pavo|ternera|cerdo|cordero|pescado|salmon|atun|bacalao|merluza|gamba|langostino|chorizo|jamon|bacon|panceta|salchicha|bistec|lomo|solomillo/,
    sweet: /azucar|sirope|miel|chocolate|cacao|mermelada|mazapan|turron|caramelo|leche condensada|dulce de leche/,
    flour: /harina|copos|avena|coco rallado|semola|galleta|maicena/,
    counted: /(\d+)(?:\s*(?:[-–ao])\s*\d+)?\s*(?:(?:pequeñas?|pequeños|grandes|iguales)\s+)*(\p{L}*(?:bolas|bolitas|magdalenas|muffins|cupcakes|galletas|panecillos|bollos|rosquillas|buñuelos|churros|porciones|trozos|rebanadas|barritas|cuadrados))(?!\p{L})/giu,
    cutOut: /porciones|trozos|rebanadas|barritas|cuadrados/i,
    pieces: /magdalena|muffin|cupcake|galleta|cookie|churro|bunuelo|rosquilla|donut|polvoron|mantecado|croissant|cruasan|palmera|panecillo|bollo|trufa|bombon|merengue|gofre|scones|torrija|bolitas/,
    slices: /bizcocho|tarta|pastel|pan\b|brownie|cheesecake|brioche|focaccia|coca|roscon|turron|barrita|hojaldre|quesada/,
  },
}
