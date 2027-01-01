import type { LineWords } from '../lineWords.ts'

const each = (words: string, unit: string, factor = 1): [string, readonly [string, number]][] => words.split(' ').map((w) => [w.replaceAll('_', ' '), [unit, factor]])
/** An adjective or participle in every ending it takes. */
const bent = (stems: string): string[] => stems.split(' ').flatMap((s) => ['', 'e', 'er', 'es', 'en', 'em'].map((end) => s + end))
const ENDED = '(?:e[rsnm]?)?'
const CUT = 'gehackt|geschnitten|gewürfelt|gerieben|geraspelt|geschält|gepresst|zerdrückt|halbiert|geviertelt|gesiebt|geschmolzen|zerlassen|abgetropft|abgespült|gewaschen|geputzt|entkernt|entsteint|geschlagen|verquirlt|getrennt|zerbröselt|zerkleinert|gezupft|geröstet|filetiert'

/** How a German recipe writes its lines. */
export const DE_LINES: LineWords = {
  units: Object.fromEntries([
    ...each('g gr gramm', 'g'), ...each('kg kilo kilogramm', 'kg'), ...each('ml milliliter', 'ml'), ...each('cl zentiliter', 'cl'), ...each('l liter ltr', 'l'), ...each('tasse tassen', 'ml', 150), ...each('becher', 'ml', 200),
    ...each('el essl esslöffel', 'msk'), ...each('tl teel teelöffel', 'tsk'), ...each('msp messerspitze messerspitzen prise prisen', 'nypa'), ...each('spritzer schuss schluck', 'skvätt'),
    ...each('handvoll hand_voll', 'näve'), ...each('klecks kleckse klacks flöckchen', 'klick'), ...each('zehe zehen', 'klyfta'), ...each('scheibe scheiben', 'skiva'), ...each('stange stangen', 'stjälk'), ...each('zweig zweige zweiglein stängel stiel stiele', 'kvist'), ...each('blatt blätter', 'blad'),
    ...each('bund bd', 'knippe'), ...each('kopf köpfe knolle knollen', 'huvud'), ...each('dose dosen glas gläser', 'burk'), ...each('packung packungen pck päckchen paket pakete pkg pckg', 'paket'), ...each('tüte tüten tütchen beutel', 'påse'), ...each('flasche flaschen', 'flaska'),
    ...each('stück stücke stk', 'bit'), ...each('platte platten', 'ark'), ...each('würfel', 'paket'), ...each('paar', 'st', 2), ...each('cm zentimeter', 'cm'), ...each('portion portionen', 'port'),
  ]),
  numbers: {
    ein: 1, eine: 1, einer: 1, einem: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, zwölf: 12, 'ein dutzend': 12, 'ein paar': 3, einige: 3,
    'ein halber': 0.5, 'ein halbes': 0.5, 'ein halb': 0.5, 'eine halbe': 0.5, 'einer halben': 0.5, 'einem halben': 0.5, 'einen halben': 0.5, halbe: 0.5, halber: 0.5, halbes: 0.5,
  },
  about: 'abtropfgewicht:?|füllmenge:?|ca\\.?|circa|etwa|ungefähr|rund|evtl\\.?|eventuell|optional:?|nach belieben:?|etwas|gut',
  /** Between the number and its measure: "1 gehäufter EL", "1 kleines Bund". */
  sizes: `gestr\\.|geh\\.|(?:gehäuft|gestrichen|klein|groß|mittelgroß|daumengroß|dick|dünn|gut|knapp|halb|reif|voll)${ENDED}`,
  of: 'von (?:der |dem |den )?',
  range: 'bis|oder',
  holding: 'mit|à|a|je',
  per: '(?<!\\p{L})(?:pro|je)(?!\\p{L})',
  or: /\s(?:oder|und\/oder|plus|zum|zur|für|nach|aus|mit|ohne|in|im|à|am|ca\.?|wie|z\.\s?B\.)\s.*$/i,
  and: 'und',
  glued: /^(\p{L}+?)(zehen?|scheiben?|blatt|blätter|zweige?|stangen?|stängel|stiele?)$/iu,
  squeezed: /^(?:etwas |den |der |die |das )?(?:(?:fein )?(?:abgeriebene|frisch gepresste)[rn]? )?(saft und (?:abgeriebene )?schale|schale und saft|saft|schale|abrieb|mark) (?:von |aus )?(.+)$/i,
  peelOnly: /(?:schale|abrieb)(?!\p{L})(?!.*saft)/iu,
  dried: /getrocknet|(?<!\p{L})getr\.|^(?!.*frisch).*bandnudeln/iu,
  fresh: /(?<!\p{L})frisch(?:e[rsnm]?)?(?!\p{L})/iu,
  kept: /(?<!\p{L})(?:dosen?|glas|konserve)(?!\p{L})/iu,
  /** "1 TL Thymian" is the dried one, "1 Bund Thymian" the fresh. */
  spooned: ['getrocknet', 'gemahlen'],
  bunched: ['frisch'],
  tinned: ['Dose', 'Glas'],
  describes: new Set([
    ...bent(`frisch getrocknet gemahlen tiefgekühlt tiefgefroren aufgetaut gefroren fein grob klein groß mittelgroß mittel dick dünn reif weich hart kalt warm heiß lauwarm zimmerwarm kochend flüssig roh gekocht vorgekocht ${CUT.replaceAll('|', ' ')} ` +
      'mehlig mehligkochend festkochend vorwiegend säuerlich süß neutral gut hochwertig ganz halb gemischt bunt glatt kraus jung mild scharf mittelscharf kräftig mager fettarm unbehandelt ungespritzt abgerieben gestrichen gehäuft knapp leicht küchenfertig entbeint ungesalzen gesalzen weiß braun dunkel hell trocken italienisch griechisch deutsch türkisch asiatisch saftig knackig rot grün gelb schwarz'),
    ...'ca circa etwa etwas nach belieben bedarf geschmack evtl eventuell optional z b tk bio g kg ml zimmertemperatur zimmer temperatur stück scheiben würfel würfeln ringe ringen streifen'.split(' '),
  ]),
  cut: new RegExp(`\\s(?:(?:sehr |fein |grob |klein |frisch |gut |dünn |dick )*(?:${CUT})${ENDED}(?=$|\\s))`, 'gi'),
  counted: { hahnch: 'Hähnchen, ganz', brathahnch: 'Hähnchen, ganz', huhn: 'Hähnchen, ganz', poulard: 'Hähnchen, ganz' },
  /** What a word alone means in a German kitchen, by the good's name. */
  same: {
    öl: 'Rapsöl', 'neutrales Öl': 'Rapsöl', Pflanzenöl: 'Rapsöl', Speiseöl: 'Rapsöl', Bratöl: 'Rapsöl', Essig: 'Branntweinessig', Weinessig: 'Weißweinessig', Mehl: 'Weizenmehl 405', Weizenmehl: 'Weizenmehl 405', Dinkelmehl: 'Dinkelmehl 630', Zucker: 'Zucker', Milch: 'Fettarme Milch', Sahne: 'Schlagsahne', 'süße Sahne': 'Schlagsahne',
    Joghurt: 'Joghurt, natur', Naturjoghurt: 'Joghurt, natur', Quark: 'Magerquark', Käse: 'Käse, gerieben', Gouda: 'Gouda, jung', Senf: 'Senf, mittelscharf', Pfeffer: 'Pfeffer, schwarz', 'schwarzer Pfeffer': 'Pfeffer, schwarz', Paprika: 'Paprika, rot', Paprikaschote: 'Paprika, rot', Paprikapulver: 'Paprikapulver, edelsüß', Muskat: 'Muskatnuss', Kümmel: 'Kümmel',
    Reis: 'Langkornreis', Spiralnudeln: 'Fusilli', Hörnchennudeln: 'Makkaroni', Kartoffel: 'Kartoffeln', Möhre: 'Karotte', Mohrrübe: 'Karotte', Gelberübe: 'Karotte', Porree: 'Lauch', Sellerie: 'Knollensellerie', Salat: 'Kopfsalat', 'grüner Salat': 'Kopfsalat', Salatgurke: 'Gurke', Schlangengurke: 'Gurke', Peperoni: 'Peperoni, mild', Chili: 'Chilischote, rot', Chilischote: 'Chilischote, rot',
    Suppengemüse: 'Suppengrün', Ei: 'Eier', Hähnchen: 'Hähnchenbrustfilet', Hähnchenbrust: 'Hähnchenbrustfilet', Hackfleisch: 'Hackfleisch, gemischt', Hack: 'Hackfleisch, gemischt', Gulasch: 'Rindergulasch', Rinderroulade: 'Rinderrouladen', Speck: 'Speck, durchwachsen', Bauchspeck: 'Speck, durchwachsen', Frühstücksspeck: 'Bacon', Schinken: 'Schinken, gekocht',
    Brühe: 'Gemüsebrühe', Fleischbrühe: 'Rinderbrühe', Rinderfond: 'Rinderbrühe', Gemüsefond: 'Gemüsebrühe', Geflügelfond: 'Hühnerbrühe', Hühnerfond: 'Hühnerbrühe', Brühwürfel: 'Gemüsebrühwürfel', Tomaten: 'Tomate', Currypaste: 'Currypaste, rot', Sojasauce: 'Sojasoße', Austernsauce: 'Austernsoße', Fischsauce: 'Fischsoße', Chilisauce: 'Chilisoße',
    Bohnen: 'Grüne Bohnen', Erbsen: 'Erbsen, tiefgekühlt', Hefe: 'Hefe, frisch', Vanille: 'Vanilleextrakt', Vanilleschote: 'Vanilleextrakt', Schokolade: 'Zartbitterschokolade', Schmelzflocken: 'Haferflocken', Kakaopulver: 'Kakao', Rotwein: 'Rotwein', Weißwein: 'Weißwein', Wein: 'Weißwein', Frischkäse: 'Frischkäse', Butterschmalz: 'Butterschmalz', Fett: 'Butter',
  },
  uncounted: /(?:sternanis|anisstern|wacholder|limettenblatt|limettenblatter|gurkenwasser|kaffirblatt|currybl|galgant|sumach|bockshornklee|schwarzkummel)/i,
  notFood: /(?:backpapier|alufolie|frischhaltefolie|holzspiess|schaschlikspiess|zahnstocher|küchengarn|rouladennadel|förmchen|gefrierbeutel)/i,
  slip: /^(?:(?:meer|jod)?salz|(?:schwarzer |weisser )?pfeffer)\b/i,
  /** A line with no number that names a part. */
  headings: /^(?:(?:außerdem|zusätzlich)(?: .{3,30})?|für (?:den|die|das) .{3,40}|zum (?:servieren|anrichten|garnieren|bestreichen|bestäuben|verzieren)|(?:der |die |das )?(?:teig|boden|belag|füllung|streusel|soße|sauce|marinade|dressing|topping|guss|glasur|deko(?:ration)?|garnitur|beilagen?|creme|salat))$/i,
  serving: /^(?:(?:außerdem )?(?:zum|für das) (?:servieren|anrichten)|(?:für die )?beilagen?|dazu)$/i,
  ingredients: /^(?:die )?zutaten(?:liste)?$|^das (?:brauchst|braucht) (?:du|ihr)$|^du brauchst$/i,
  page: {
    how: /^(?:(?:die )?zubereitung|anleitung|so (?:geht(?:’|')?s|wird(?:’|')?s gemacht)|schritte)\b.{0,30}$/i,
    ingredients: /^(?:die )?zutaten|^du brauchst/i,
    serves: /(?:portionen|personen|ergibt|reicht für)\D{0,4}(\d+)|(\d+)(?:[-–]\d+)? ?(?:portionen|personen)/i,
    servesLine: /^(?:portionen|ergibt|für \d+ (?:portionen|personen))/i,
  },
}
