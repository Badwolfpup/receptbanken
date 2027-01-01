import type { Kitchen } from '../../kitchen.ts'
import { wordAlone } from '../ordform.ts'
import { cutsIn, span } from './styck.ts'

const minutes = (t: readonly [number, number]) => `${span(t)} Minuten`
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1)
const one = (word: string) => wordAlone(word, 'de')
const WORDS: Readonly<Record<string, string>> = { gesalzen: 'salz', salzen: 'salz', gesalzene: 'salz', gepfeffert: 'pfeffer', pfeffern: 'pfeffer', buttern: 'butter', zuckern: 'zucker', eigelb: 'ei', eigelbe: 'ei', eiweiß: 'ei', eiweiße: 'ei' }

/** The accusative and the dative of what a dish is eaten with: "den Reis", "mit dem Reis". */
const BREADS: readonly (readonly [RegExp, string, string])[] = [
  [/tortilla/i, 'die Tortillas', 'den Tortillas'], [/baguette/i, 'das Baguette', 'dem Baguette'], [/ciabatta/i, 'das Ciabatta', 'dem Ciabatta'], [/focaccia/i, 'die Focaccia', 'der Focaccia'],
  [/naan/i, 'das Naan-Brot', 'dem Naan-Brot'], [/pita/i, 'das Pitabrot', 'dem Pitabrot'], [/fladen/i, 'das Fladenbrot', 'dem Fladenbrot'], [/brötchen|semmel/i, 'die Brötchen', 'den Brötchen'], [/brezel|breze/i, 'die Brezeln', 'den Brezeln'],
]
const known = (the: string, dative: string) => ({ the, with: `mit ${dative}`, on: `auf ${dative}` })

export const DE: Kitchen = {
  cuts: cutsIn(
    'de',
    {
      minutes,
      hours: (t) => `${span(t)} Stunden`,
      air: (degrees, time) => `${degrees} °C für ${time}`,
      pieces: (the) => `${capital(the)} in mundgerechte Stücke schneiden.`,
      strips: (the) => `${capital(the)} in dünne Streifen schneiden.`,
      dice: (the) => `${capital(the)} in 3 cm große Stücke schneiden.`,
    },
    [
      ['thighBoneless', 'Hähnchenoberschenkel ohne Knochen', /^(hähnchen|hühner)(ober|unter)?(schenkel|keulen?)(filets?|.*(ohne knochen|entbeint|ausgelöst))/i, 'das Hähnchenfleisch', { it: 'es' }],
      ['drumstick', 'Hähnchenunterkeulen', /^(hähnchen|hühner)unter(keulen?|schenkel)/i, 'die Hähnchenkeulen', { many: true }],
      ['thigh', 'Hähnchenoberschenkel', /^(hähnchen|hühner)ober(schenkel|keulen?)/i, 'die Hähnchenschenkel', { many: true }],
      ['leg', 'Hähnchenschenkel', /^(hähnchen|hühner)(schenkel|keulen?)/i, 'die Hähnchenschenkel', { many: true }],
      ['breast', 'Hähnchenbrustfilet', /^(hähnchen|hühner)(brust|innenfilet|filet)/i, 'das Hähnchenbrustfilet', { it: 'es' }],
      ['wing', 'Hähnchenflügel', /^(hähnchen|hühner)flügel|^chicken wings/i, 'die Hähnchenflügel', { many: true }],
      ['turkey', 'Putenbrustfilet', /^(puten|truthahn)(brust|schnitzel|filet)/i, 'das Putenfleisch', { it: 'es' }],
      ['tenderloin', 'Schweinefilet', /^schweine(filet|lende)/i, 'das Schweinefilet', { it: 'es' }],
      ['chop', 'Schweinekotelett', /^schweine(koteletts?|rückensteaks?|schnitzel|lachs|minutensteaks?)/i, 'das Schweinefleisch', { it: 'es' }],
      ['steak', 'Rumpsteak', /^(rump|hüft|flank|minuten|filet|rinder|entrec[oô]te|rib-?eye)-?steaks?|^entrec[oô]te|^rinder(filet|lende|hüfte)|^roastbeef/i, 'das Steak', { it: 'es' }],
      ['beefStrips', 'Rindergeschnetzeltes', /^rindergeschnetzeltes|^rindfleischstreifen/i, 'das Rindfleisch', { it: 'es' }],
      ['dicedBeef', 'Rindergulasch', /^(rinder|rinds)gulasch/i, 'das Rindfleisch', { it: 'es' }],
      ['dicedPork', 'Schweinegulasch', /^schweinegulasch/i, 'das Schweinefleisch', { it: 'es' }],
      ['dicedLamb', 'Lammgulasch', /^lammgulasch/i, 'das Lammfleisch', { it: 'es' }],
      ['braising', 'Rinderschmorbraten', /^rinder(schmor)?braten|^rinder(schulter|nacken|keule|beinscheiben?|wade|bug)|^tafelspitz/i, 'das Rindfleisch', { it: 'es' }],
      ['brisket', 'Rinderbrust', /^rinderbrust/i, 'die Rinderbrust', { it: 'sie' }],
      ['porkShoulder', 'Schweineschulter', /^schweine(schulter|nacken|kamm|braten|bug|bauch)/i, 'das Schweinefleisch', { it: 'es' }],
      ['lambShoulder', 'Lammschulter', /^lamm(schulter|keule|nacken)/i, 'das Lammfleisch', { it: 'es' }],
    ],
  ),
  degrees: ' °C',
  meat: { the: 'das Fleisch', it: 'es', them: 'sie' },
  heads: { Kyckling: 'Hähnchen', 'Kyckling med ben': 'Hähnchen', Fläsk: 'Schweine', Nöt: 'Rinder', Lamm: 'Lamm' },
  compound: true,
  side: {
    kinds: [
      [/asia|mie|reisnudeln?|glasnudeln?|udon|soba|ramen|wok-?nudeln?|instantnudeln?|chinesische/i, 'nudlar'],
      [/kartoffel/i, 'potatis'],
      [/(^|[^a-zäöü])reis|(basmati|jasmin|natur|langkorn|risotto|wild|milch|parboiled-?|sushi)reis/i, 'ris'],
      [/brot|brötchen|semmel|brezel|ciabatta|baguette|tortilla|focaccia|naan|pita|fladen/i, 'matbrod'],
    ],
    sweet: /süßkartoffel/i,
    eaten: (kind, name) => {
      if (kind === 'pasta') return known('die Nudeln', 'den Nudeln')
      if (kind === 'nudlar') return known('die Asianudeln', 'den Asianudeln')
      if (kind === 'ris') return known('den Reis', 'dem Reis')
      if (kind === 'potatis') return /süßkartoffel/i.test(name) ? known('die Süßkartoffeln', 'den Süßkartoffeln') : known('die Kartoffeln', 'den Kartoffeln')
      const bread = BREADS.find(([re]) => re.test(name))
      return bread ? known(bread[1], bread[2]) : known('das Brot', 'dem Brot')
    },
    none: 'die Beilage',
    water: 'Wasser',
    pastaWater: 'vom Nudelwasser',
    savesWater: /(nudel|koch|pasta)wasser/i,
  },
  steps: {
    pasta: (t) => (t ? `Das Nudelwasser zum Kochen bringen und die Nudeln ${minutes(t)} kochen.` : 'Das Nudelwasser zum Kochen bringen und die Nudeln nach Packungsangabe kochen.'),
    saveWater: 'Etwas Kochwasser aufheben.',
    noodles: (t) => `Die Asianudeln ${t ? minutes(t) : 'nach Packungsangabe'} kochen und abgießen.`,
    rice: (t) => (t ? `Den Reis aufsetzen und zugedeckt bei schwacher Hitze ${minutes(t)} garen.` : 'Den Reis aufsetzen und nach Packungsangabe garen.'),
    potatoes: (the, n) => `${capital(the)} schälen, in gleich große Stücke schneiden und in Salzwasser weich kochen, etwa ${n} Minuten.`,
    tortillas: 'Die Tortillas in einer trockenen Pfanne oder in der Mikrowelle erwärmen.',
    bread: (the, t) => `${capital(the)} nach Packungsangabe im Ofen aufbacken, ${minutes(t)}.`,
    topping: (text) => ` und ${text} darüberstreuen`,
    plateUp: (dish, topping) => `${capital(dish)} anrichten${topping}.`,
    servedWith: (eaten) => `${capital(eaten.with)} servieren.`,
    divide: (topping) => `Auf Teller verteilen${topping}.`,
    layUp: (the) => `${capital(the)} anrichten.`,
    spoonOver: (dish, topping) => `${capital(dish)} darübergeben${topping}.`,
    meanwhile: 'Währenddessen',
    withLeft: (n) => `Wenn noch etwa ${n} Minuten übrig sind`,
  },
  needs: {
    describing: new Set('frisch getrocknet gemahlen groß klein mittelgroß rot weiß schwarz grün gelb braun dunkel hell ganz gehackt gewürfelt passiert gestückelt geschält tiefgekühlt süß scharf mild fettarm leicht extra natives nativ gemischt gerieben geriebener und mit ohne die der das knochen haut art stück stücke scheiben'.split(' ').map(one)),
    single: (word) => WORDS[word] ?? one(word),
    water: /\p{L}*(nudel|koch|salz|pasta)wasser\p{L}*/giu,
    season: /(?<!\bmit\b[^.]*)\b(würzen|abschmecken|würze)(?!\p{L})/iu,
    seasoning: ['salz', one('pfeffer')],
    meat: ['fleisch'],
  },
  counted:
    /(?<![\d,.])(\d+(?:[.,/]\d+)?|\d*[½¼¾⅓⅔]|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|zwölf)\s*(?:(?:-|–|bis)\s*\d+\s*)?(?:(?!minut|stund|sekund|cm|mm|grad)[a-zäöüß]+\s+)?(EL|TL|Esslöffel|Teelöffel|g|Gramm|kg|ml|cl|l|Liter|Eier|Eigelbe?|Frikadellen|Bällchen|Hackbällchen|Kugeln|Burger|Patties|Pfannkuchen|Portionen|Teller|Schüsseln|Schalen|Filets|Keulen|Schenkel|Flügel|Spieße|Rollen|Wraps|Tortillas|Brötchen|Zehen|Knoblauchzehen|Fladen|Knödel|Klöße)(?![a-zäöüß])/i,
  lighter: [
    ['Schlagsahne', 'Kochsahne'], ['Crème fraîche', 'Crème légère'], ['Schmand', 'Saure Sahne'], ['Frischkäse', 'Frischkäse, leicht'], ['Mayonnaise', 'Mayonnaise, leicht'], ['Kokosmilch', 'Kokosmilch, leicht'],
  ],
  milk: 'Fettarme Milch',
  creams: ['Schlagsahne', 'Kochsahne'],
  thickens: /mehl|stärke|soßenbinder/i,
  sour: /tomat|(?<!sch)wein|essig|zitrone|limette/i,
  change: {
    MINCE: ['Hackfleisch, gemischt', 'Rinderhackfleisch', 'Schweinehackfleisch', 'Geflügelhackfleisch', 'Lammhackfleisch'],
    QUICK: ['Hähnchenbrustfilet', 'Hähnchenoberschenkel ohne Knochen', 'Schweinefilet', 'Rumpsteak'],
    SLOW: ['Rinderschmorbraten', 'Schweinegulasch', 'Lammgulasch', 'Hähnchenoberschenkel ohne Knochen'],
  },
  stew: /eintopf|gulasch|ragout|ragù|suppe|curry|bolognese|schmor|(^|\s)chili($|\s)|hacksoße|hackfleischsoße|frikassee|fleischtopf/i,
  isItsBase: /gratin|auflauf|lasagne|risotto|paella|suppe|eintopf|carbonara|salat|pizza|brot\b|sandwich|ramen|wok|bolognese|pasta|nudel|spaghetti|spatzle|knodel|gnocchi|kartoffel|bratreis|reispfanne/,
  dinner: /fleisch|hahnchen|huhn|\bpute|rind|schwein|lamm|fisch|lachs|wurst|frikadelle|schnitzel|gulasch|eintopf|auflauf|gratin/,
  baking: {
    surely: /(?<!pfann|reibe|flamm|zwiebel|kartoffel|fisch|speck|eier|gemuse|spinat)kuchen|torte(?!llini)|tortchen|muffin|cupcake|brownie|cookie|platzchen|keks|lebkuchen|stollen|apfelstrudel|quarkballchen|\bberliner\b|krapfen|zimtschnecke|hefeschnecke|nussschnecke|hefezopf|hefeteig|streusel|crumble|mousse|pudding|tiramisu|panna ?cotta|grutze|\beis\b|dessert|nachtisch|makrone|baiser|windbeutel|croissant|brotteig|hefebrot|sauerteig|\bbrot\b(?! mit)|baguette(?! mit)|ciabatta(?! mit)|focaccia|(?<!wurst|hamburger|matjes|fisch)brotchen(?! mit)|scones|waffel|schokokuss|praline|truffel(?!ol)|konfekt|kompott/,
    perhaps: /kuchen|strudel|brot|taschen|riegel|zopf|schnecken|ballchen/,
    dish: /pfannkuchen|kaiserschmarrn|milchreis|porridge|omelett?e?|pizza|flammkuchen|quiche|auflauf|gratin|suppe|eintopf|salat|sosse|sauce|sandwich|toast|burger|curry|gulasch|knodel|spatzle|ruhrei|armer ritter|arme ritter|dip\b|frikadelle/,
    meat: /fleisch|hahnchen|huhn|\bpute|rind|schwein|lamm|fisch|lachs|thunfisch|garnele|wurst|schinken|speck|hack|schnitzel|steak|braten/,
    sweet: /zucker|sirup|honig|schokolade|kakao|konfiture|marmelade|marzipan|nougat|karamell|kondensmilch|kuvertur/,
    flour: /mehl|haferflocken|kokosraspel|griess|keks|starke/,
    counted: /(\d+)(?:\s*(?:[-–]|bis)\s*\d+)?\s*(?:(?:kleine|große|gleich große|gleichgroße|gleiche|runde)\s+)*(\p{L}*(?:Kugeln|Brötchen|Muffins|Cupcakes|Plätzchen|Kekse|Cookies|Krapfen|Schnecken|Bällchen|Stücke|Scheiben|Riegel|Portionen|Teile))(?!\p{L})/giu,
    cutOut: /stücke|scheiben|riegel/i,
    pieces: /muffin|cupcake|platzchen|keks|cookie|brotchen|berliner|krapfen|schnecke|makrone|baiser|windbeutel|croissant|ballchen|praline|truffel|waffel|scones|tortchen|hornchen|donut/,
    slices: /kuchen|torte|brot|brownie|stollen|strudel|zopf|focaccia|baguette|ciabatta|riegel/,
  },
}
