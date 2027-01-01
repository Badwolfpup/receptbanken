import type { LineWords } from '../lineWords.ts'

const each = (words: string, unit: string, factor = 1): [string, readonly [string, number]][] => words.split(' ').map((w) => [w.replaceAll('_', ' '), [unit, factor]])

/** How an Italian recipe writes its lines: "320 g di spaghetti", "2 cucchiai d’olio", "sale q.b.", "Guanciale 150 g". */
export const IT_LINES: LineWords = {
  units: Object.fromEntries([
    ...each('g gr grammi grammo', 'g'), ...each('etto etti', 'g', 100), ...each('kg chilo chili chilogrammo chilogrammi', 'kg'),
    ...each('ml millilitri millilitro', 'ml'), ...each('cl', 'cl'), ...each('l lt litro litri', 'l'), ...each('dl decilitri decilitro', 'ml', 100),
    ...each('tazza tazze', 'ml', 250), ...each('tazzina tazzine', 'ml', 50), ...each('tazzina_da_caffè tazzine_da_caffè', 'ml', 50), ...each('bicchiere bicchieri', 'ml', 200), ...each('bicchierino bicchierini', 'ml', 40),
    ...each('cucchiaio cucchiai cucchiaiata cucchiaiate cucchiaio_da_tavola cucchiai_da_tavola', 'msk'), ...each('cucchiaino cucchiaini cucchiaino_da_tè cucchiaini_da_tè', 'tsk'),
    ...each('pizzico pizzichi presa punta_di_cucchiaino', 'nypa'), ...each('filo goccio goccia gocce spruzzata spruzzo', 'skvätt'), ...each('manciata manciate pugno pugni', 'näve'), ...each('noce_di noci_di fiocchetto fiocchetti', 'klick'),
    ...each('spicchio spicchi', 'klyfta'), ...each('fetta fette fettina_sottile', 'skiva'), ...each('costa coste gambo gambi', 'stjälk'), ...each('rametto rametti', 'kvist'), ...each('foglia foglie fogliolina foglioline', 'blad'),
    ...each('mazzetto mazzetti mazzo mazzi ciuffo ciuffi', 'knippe'), ...each('cespo cespi testa teste', 'huvud'), ...each('scatola scatole scatoletta scatolette barattolo barattoli vasetto vasetti lattina lattine latta latte_di', 'burk'),
    ...each('confezione confezioni pacco pacchi pacchetto pacchetti rotolo rotoli panetto panetti vaschetta vaschette', 'paket'), ...each('busta buste bustina bustine sacchetto sacchetti', 'påse'), ...each('bottiglia bottiglie', 'flaska'),
    ...each('pezzo pezzi pezzetto pezzetti', 'bit'), ...each('foglio fogli sfoglia_di', 'ark'), ...each('cm', 'cm'), ...each('porzione porzioni', 'port'),
  ].filter(([word]) => word !== 'latte di')),
  numbers: { un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, dodici: 12, mezzo: 0.5, mezza: 0.5, 'un mezzo': 0.5, 'un quarto di': 0.25, 'un paio di': 2, qualche: 3, 'una decina di': 10, 'una dozzina di': 12 },
  about: 'circa|all’incirca|indicativamente|facoltativo:?|opzionale:?|q\\.?b\\.?(?: di)?|quanto basta(?: di)?',
  sizes: 'abbondante|abbondanti|scarso|scarsi|raso|rasi|colmo|colmi|generoso|generosa|bel|bella|buon|buona|piccolo|piccola|piccoli|piccole|grande|grandi|grosso|grossa|medio|media|medi|medie',
  of: 'di |d’|del |della |dello |dell’|dei |degli |delle ',
  range: 'o|a',
  holding: 'da|di',
  headFirst: true,
  per: '(?<!\\p{L})(?:ciascun[oa]?|cadauno|ognun[oa]|l’un[oa]|a testa)(?!\\p{L})',
  or: /\s(?:o|oppure|e\/o|con(?! carne| frutta)|tipo|circa|più|da (?:grattugiare|tagliare|servire|friggere|spremere)|per(?! (?:dolci|torte|pizza|la pizza|risotti|brodo|hamburger|hot|tramezzini|tacos|fajitas|pollo|arrosti|popcorn|pastina|salati|sughi|wok|insalata|insalate|nachos|saltati|sushi|involtini|spezzatino|minestrone|minestre|lasagne|cioccolata))(?= ))\s.*$/i,
  and: 'e',
  squeezed: /^(?:il |la )?((?:il )?succo(?: e (?:la )?scorza)?|(?:la )?(?:scorza|buccia)(?: grattugiata| e (?:il )?succo)?)(?: di| d’) ?(?=\d|un |una |mezzo |mezza |½)(.+)$/i,
  peelOnly: /(?<!\p{L})(?:scorza|scorze|buccia)(?!\p{L})(?!.*(?<!\p{L})succo(?!\p{L}))/iu,
  dried: /(?<!\p{L})(?:secc[oa]|secchi|secche|essiccat[oaie])(?!\p{L})/iu,
  fresh: /(?<!\p{L})fresc(?:o|a|hi|he)(?!\p{L})/iu,
  kept: /(?<!\p{L})(?:in scatola|in barattolo|in lattina|in vasetto)(?!\p{L})/iu,
  spooned: ['secco', 'secca', 'in polvere'],
  bunched: [],
  tinned: ['in scatola'],
  describes: new Set(
    ('fresco fresca freschi fresche secco secca secchi secche surgelato surgelata surgelati surgelate congelato congelati tritato tritata tritati tritate grattugiato grattugiata grattugiati grattugiate affettato affettata affettati affettate sbucciato sbucciata sbucciati sbucciate ' +
      'sgocciolato sgocciolata sgocciolati sgocciolate denocciolate denocciolati pelato pelata maturo matura maturi mature medio media medi medie grande grandi piccolo piccola piccoli piccole grosso grossa grossi grosse intero intera interi intere biologico biologica biologici biologiche bio buono buona ' +
      'qb q.b. q.b quanto basta abbondante caldo calda freddo fredda tiepido tiepida bollente fuso fusa morbido morbida ammorbidito fine fini finemente sottile sottili facoltativo facoltativa opzionale circa colmo colmi raso rasi scarso extra vergine nostrano nostrana dolce macinato macinata a temperatura ambiente cubetti dadini fettine rondelle listarelle julienne pezzetti cotto cotta lessato lessati lessate ammollato ammollati ' +
      'il la lo i gli le un una di d qualche non trattato trattata trattati trattate rotonda rotondo rettangolare sodo soda sodi sode').split(' '),
  ),
  cut: /\s(?:(?:finemente |ben |già )?(?:tritat[oaie]|grattugiat[oaie]|affettat[oaie]|sbucciat[oaie]|sgocciolat[oaie]|ammollat[oaie]|denocciolat[oaie]|tagliat[oaie]|pulit[oaie]|lavat[oaie]|fus[oaie]|ammorbidit[oaie]|sgusciat[oaie]|spellat[oaie]|deliscat[oaie]|setacciat[oaie]|sbattut[oaie]|ridott[oaie])|a (?:fettine|fette|dadini|cubetti|julienne|rondelle|pezzetti|listarelle|strisce|spicchi|metà|cimette|piacere|temperatura ambiente)|q\.?b\.?|quanto basta|per (?:servire|guarnire|decorare|spolverare|spolverizzare|completare|condire|friggere|ungere|fermare|la teglia|lo stampo|la superficie|il piano)|facoltativ[oaie]|biologic[oaie])(?=$|\s)/gi,
  counted: { poll: 'Pollo intero', conigl: 'Coniglio a pezzi', tacchin: 'Tacchino intero' },
  same: {
    pasta: 'Pasta corta', riso: 'Riso parboiled', olio: 'Olio extravergine di oliva', 'olio d’oliva': 'Olio extravergine di oliva', vino: 'Vino bianco', cioccolato: 'Cioccolato fondente', lievito: 'Lievito per dolci', brodo: 'Brodo vegetale', sale: 'Sale fino', pepe: 'Pepe nero', farina: 'Farina 00',
    manzo: 'Spezzatino di manzo', maiale: 'Spezzatino di maiale', vitello: 'Fettine di vitello', agnello: 'Spezzatino di agnello', pollo: 'Petto di pollo', tacchino: 'Fesa di tacchino', peperoncino: 'Peperoncino fresco', peperone: 'Peperone rosso', fagioli: 'Fagioli borlotti', insalata: 'Lattuga', funghi: 'Funghi champignon',
    olive: 'Olive nere', salsiccia: 'Salsiccia', noodle: 'Noodles all’uovo', formaggio: 'Formaggio grattugiato', panna: 'Panna fresca', latte: 'Latte intero', zafferano: 'Zafferano', curry: 'Curry in polvere', vaniglia: 'Estratto di vaniglia', prosciutto: 'Prosciutto crudo', cacao: 'Cacao amaro', pane: 'Pane casereccio', uovo: 'Uova',
  },
  uncounted: /\b(?:bacche di ginepro|ginepro|anice stellato|sumac|zaatar|fieno greco|foglie di curry|acqua di cottura|ghiaccio)\b/i,
  notFood: /(?:carta (?:da )?forno|carta da cucina|stecchini|stuzzicadenti|spiedini|spago|pirottini|alluminio|pellicola)/i,
  slip: /^(?:sale|pepe)\b/i,
  headings: /^(?:per servire|per guarnire|per decorare|per completare|per (?:il |la |lo |l’|i |gli |le )?[^\d]{3,40}|(?:la |il )?(?:salsa|marinata|condimento|impasto|ripieno|farcitura|copertura|guarnizione|glassa|base))$/i,
  serving: /^(?:per (?:servire|accompagnare)|contorno)$/i,
  ingredients: /^(?:gli )?ingredienti$|^cosa (?:serve|ti serve)$|^occorrente$/i,
  page: {
    how: /^(?:(?:la )?preparazione|procedimento|come (?:si )?(?:prepara|preparare|fare).*|istruzioni|metodo)\b.{0,30}$/i,
    ingredients: /^(?:gli )?ingredienti|^cosa (?:serve|ti serve)/i,
    serves: /(?:(?:dosi )?per|porzioni:?|persone:?)\s*(\d+)|(\d+)(?:[-–]\d+)? ?(?:persone|porzioni)/i,
    servesLine: /^(?:(?:dosi )?per \d|porzioni|persone)/i,
  },
}
