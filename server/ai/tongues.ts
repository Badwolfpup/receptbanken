/**
 * What the AI is told in German, French, Spanish and Italian: the same exchanges as in English (tongue.ts), with each
 * language's own examples. Their nouns have a gender, and German has cases, so what the program puts in ({kött}, {bas})
 * is only right where the words round it hold for any of them.
 */
import { kitchenOf } from '../../src/kitchen.ts'
import type { Language } from '../../src/language.ts'
import type { Tongue } from './tongue.ts'

type Words = {
  /** In Swedish: "en tysk receptbank", "på tyska". */
  adjective: string
  name: string
  table: string
  /** How the original's loose words are read. */
  loose: string
  oil: string
  stands: string
  /** The heavy one and the light one, and what one word covers. */
  heavy: string
  light: string
  cream: string
  /** A word in the form it has in the steps. */
  sage: string
  never: string
  headings: string
  beside: string
  /** How a step is written, with an example. */
  manner: string
  perServing: string
  rows: string
  atOnce: string
  oven: string
  ovenTime: string
  bent: string
  butter: string
  base: readonly [the: string, withIt: string, onIt: string]
  baseCare: string
  serve: readonly [right: string, wrong: string]
  meat: string
  meatCare: string
  grade: readonly [degrees: string, sentence: string]
  air: string
  notInAir: string
  kitchens: string
  itself: string
  spelling: string
  spoons: string
  good: string
  soup: string
  fresh: string
  clips: string
}

const instead = (w: Words): Tongue['instead'] => [
  ['i en svensk receptbank', `i en ${w.adjective} receptbank. Reglerna är på svenska, men receptet skrivs på ${w.name}`],
  ['"färs" i en taco är köttfärs, "grädde" i en gryta är matlagningsgrädde', w.loose],
  ['search är det kortaste svenska ord man hittar den med i en butik, utan mängd och beskrivning: "tryffelolja"', `search är det kortaste ord på ${w.name} man hittar den med i en ${w.adjective} butik, utan mängd och beskrivning: "${w.oil}"`],
  ['"vin" för champagne, "olivolja" för tryffelolja', w.stands],
  ['Du tar en lättare vara för kaloriernas skull (matlagningsgrädde för vispgrädde)', `Du tar en lättare vara för kaloriernas skull (${w.light} för ${w.heavy})`],
  ['word är ordet för used i stegen, i bestämd form: "salvian"', `word är ordet för used i stegen, med artikeln och i den form det har där: "${w.sage}". ${w.never}`],
  ['Kan samma ord stå för båda ("grädden")', `Kan samma ord stå för båda ("${w.cream}")`],
  ['kött i g, lök och paprika i st, grädde i dl, kryddor i tsk eller krm', 'kött i g, lök och paprika i st, grädde och mjölk i ml, kryddor i tsk'],
  ['matlagningsgrädde i stället för vispgrädde, lite mindre ost', `${w.light} i stället för ${w.heavy}, lite mindre ost`],
  ['har varje del en rubrik: "Gryta", "Marinad", "Sås"', `har varje del en rubrik. "Marinad", "Sås" och "Tillbehör" skriver du precis så, på svenska, eftersom programmet översätter dem. Alla andra rubriker är på ${w.name}: ${w.headings}`],
  ['Sallad, stekt ägg, tzatziki, lingon och annat vid sidan', w.beside],
  ['Skriv på enkel svenska i du-form', w.manner],
  ['Säg det per portion ("forma 2 biffar per portion"), eller peka på raden ("yoghurten", "hälften av smöret"). Tider, temperaturer och "högst fyra åt gången" får stå.', `Säg det per portion ("${w.perServing}"), eller peka på raden (${w.rows}). Tider, temperaturer och "${w.atOnce}" får stå.`],
  ['Ugnen skrivs "200° varmluft (220° över-/undervärme)", alltså 20–25° högre inom parentes. Säger originalet bara en temperatur är det vanlig ugnsvärme, och då sänker du 20–25° för varmluften.', `Ugnen skrivs "${w.oven}", alltså 20° högre inom parentes. Säger originalet bara en temperatur är det vanlig ugnsvärme, och då sänker du 20° för varmluften. Grader i Fahrenheit räknar du om.`],
  ['"finhacka de inlagda rödbetorna", aldrig som de står i listan ("rödbetor, skivade")', w.bent],
  ['säg vilken: "smöret till potatisen"', `säg vilken: "${w.butter}"`],
  ['Skriv i stället {bas}, som blir "riset", {med bas}, som blir "med riset", eller {på bas}, som blir "på riset". Så "servera grytan {med bas}", aldrig "servera grytan med potatisen {med bas}".', `Skriv i stället {bas}, som blir "${w.base[0]}", {med bas}, som blir "${w.base[1]}", eller {på bas}, som blir "${w.base[2]}". ${w.baseCare} Orden inom klammer skriver du på svenska, precis som här. Så "${w.serve[0]}", aldrig "${w.serve[1]}".`],
  ['{kött} eller {Kött} ("kycklingfilén") i stället för namnet, {den} för den/dem, {skär} för hela meningen som skär det i bitar, {grad} för kärntemperaturen ("72°", så skriv "tills {kött} är {grad} inuti"), och {ugnstid} (vid 200° varmluft)', `{kött} eller {Kött} ("${w.meat}", med artikeln) i stället för namnet, {skär} för hela meningen som skär det i bitar, {grad} för kärntemperaturen ("${w.grade[0]}", så skriv "${w.grade[1]}"). ${w.meatCare} Använd inte {den}: säg {kött} igen. {ugnstid} blir minuterna med sitt ord (skriv aldrig ordet för minuter efter det), vid ${w.ovenTime}`],
  ['{airtid} ger köttets grader och tid ("190° i 12–16 minuter")', `{airtid} ger köttets grader och tid ("${w.air}")`],
  ['Gratänger, grytor, soppor och ugnspannkaka', w.notInAir],
  ['(husman, italienskt, asiatiskt, indiskt, franskt, grekiskt, amerikanskt, tex-mex)', `(${w.kitchens}italienskt, asiatiskt, indiskt, franskt, spanskt, grekiskt, amerikanskt, tex-mex). Taggarna skriver du på svenska precis som här, eftersom programmet översätter dem`],
  ['Det gäller inte när det är själva rätten: potatisgratäng, pasta carbonara, lasagne, hamburgare, fattiga riddare.', `Det gäller inte när det är själva rätten: ${w.itself}.`],
]

const also = (w: Words): string => `

# Språket
- Allt som syns för den som lagar är på ${w.name}: title, description, cuisine, steps, airfryerSteps, notes, name i missing, from, to, used, word och otherWord, och namnet i other. ${w.spelling}
- Enheterna heter msk för matsked (15 ml), tsk för tesked (5 ml), klyfta för en klyfta vitlök och st för en hel. Skriv dem så i unit. ${w.spoons}
- Amerikanska cups och ounces räknas om till g eller ml efter vad varan väger.`

const picks = (w: Words): Tongue['picks'] => [
  ['i en svensk receptbank', `i en ${w.adjective} receptbank`],
  ['tryffelchips är inte tryffelolja, och "Soppa sparris" är inte sparris', w.soup],
  ['Finns varan bara under ett vidare namn hos Livsmedelsverket', `Finns varan bara under ett vidare namn i ${w.table}`],
  ['Träffar från Willys går före dem från Citygross, och svenska före USDA', 'Träffar från landets egen livsmedelstabell och butik går före USDA'],
  ['den vanligaste sorten, helst Garant, i vanlig storlek', 'den vanligaste sorten, helst butikens egen, i vanlig storlek'],
  ['vad varan heter på svenska, kort, i ental och utan märke, som den kallas i receptet: "Tryffelolja", "Rosenvatten". En färsk ört heter "Färsk …".', `vad varan heter på ${w.name}, kort och utan märke eller butik, som den kallas i receptet: ${w.good}. ${w.fresh}`],
  ['högst tre andra svenska ord', `högst tre andra ord på ${w.name}`],
  ['enheterna man mäter den i när man lagar mat, den vanligaste först', 'enheterna man mäter den i när man lagar mat, den vanligaste först (msk är matsked, tsk tesked, klyfta en klyfta vitlök, st en hel)'],
  ['vad en deciliter ungefär väger, om den mäts i dl, msk, tsk eller krm', 'vad 100 ml ungefär väger, om den mäts i ml, msk eller tsk'],
]

/** What counts pieces (src/sprak/kok/), but for what is said per serving or a few at a time. */
const counted = (language: Exclude<Language, 'sv'>, before: string, after: string): RegExp => {
  const { source, flags } = kitchenOf(language)!.counted
  return new RegExp(`${before ? `(?<!${before})` : ''}(?:${source})(?!\\s+(?:${after}))`, flags.includes('u') ? flags : `${flags}u`)
}

type Checks = Pick<Tongue, 'never' | 'counted' | 'seasoning' | 'cooksBase' | 'twice' | 'agrees' | 'timed'>
const tongue = (w: Words, checks: Checks): Tongue => ({
  instead: instead(w), also: also(w), units: ['g', 'ml', 'msk', 'tsk', 'st', 'klyfta'],
  translate: `Är det på ett annat språk än ${w.name} översätter du det till ${w.name}. Räkna om amerikanska och andra mått till gram och milliliter.`,
  picks: picks(w), clips: `\n\n# Språket\n- Receptet är på ${w.name}, och de små stegen, serveDish, toppText och mix skrivs på samma språk: ${w.clips} Ord inom klammer står kvar på svenska.`,
  ...checks,
})

const PUT_IN = String.raw`|\{(?:ugnstid|airtid|sjudtid|stektid)\}`
const NUMBER = 'Verbet eller adjektivet efter {kött} passar inte för alla köttslag'

export const GERMAN: Tongue = tongue(
  {
    adjective: 'tysk', name: 'tyska', table: 'BLS, den tyska livsmedelstabellen',
    loose: '"Hackfleisch" i en taco är Rinderhackfleisch, "Sahne" i en gryta är Kochsahne eller Schlagsahne efter vad som står',
    oil: 'Trüffelöl', stands: '"Wein" för champagne, "Olivenöl" för tryffelolja', heavy: 'Schlagsahne', light: 'Kochsahne', cream: 'die Sahne', sage: 'den Salbei',
    never: 'Skriv meningarna så att just den formen, ackusativ, står i alla steg: "die Kochsahne zugießen", aldrig "mit der Kochsahne"',
    headings: '"Füllung", "Belag"', beside: 'Sallad, stekt ägg, tzatziki, Preiselbeeren och annat vid sidan',
    manner: 'Skriv på enkel tyska med verbet i infinitiv sist, som i tyska kokböcker ("Das Öl in einer Pfanne erhitzen.")',
    perServing: 'pro Portion 2 Frikadellen formen', rows: '"den Joghurt", "die Hälfte der Butter"', atOnce: 'höchstens vier auf einmal',
    oven: '200 °C Umluft (220 °C Ober-/Unterhitze)', ovenTime: '200 °C Umluft',
    bent: '"die gehackten Tomaten zugeben", aldrig som de står i listan ("Tomaten, gehackt, Dose")', butter: 'die Butter für die Kartoffeln',
    base: ['den Reis', 'mit dem Reis', 'auf dem Reis'],
    baseCare: '{bas} är alltid ackusativ, som objekt: "{bas} unterheben". Efter mit, zu, von eller auf skriver du {med bas} eller {på bas} i stället.',
    serve: ['Das Gulasch {med bas} servieren', 'Das Gulasch mit Kartoffeln {med bas} servieren'],
    meat: 'das Hähnchenbrustfilet',
    meatCare: 'Det är alltid ackusativ och kan bli både ental och flertal ("das Hähnchenbrustfilet", "die Hähnchenschenkel"). Så ha det bara som objekt ("{kött} goldbraun anbraten", "{kött} in die Soße geben"), aldrig efter mit, zu, von eller bei, och aldrig som subjekt med ett verb ("bis {kött} gar ist").',
    grade: ['75 °C', '{kött} garen, bis die Kerntemperatur {grad} beträgt'], air: '190 °C für 12–16 Minuten',
    notInAir: 'Aufläufe, gratänger, grytor och soppor', kitchens: 'husman, ', itself: 'Kartoffelgratin, Spaghetti Carbonara, Lasagne, Hamburger, Käsespätzle, Arme Ritter',
    spelling: 'Ord och stavning som i Tyskland: Hackfleisch, Hähnchen, Möhre, Paprika, Frühlingszwiebel, Soße, Quark. Decimaltecknet är komma.',
    spoons: 'I stegen skriver du "EL" och "TL" om du behöver orden.', good: '"Trüffelöl", "Rosenwasser"',
    soup: 'Trüffelchips är inte Trüffelöl, och "Spargelcremesuppe" är inte sparris', fresh: 'En färsk ört heter "Basilikum, frisch" och en torkad "Basilikum, getrocknet".',
    clips: 'serveDish "das Gulasch" och toppText "den Parmesan" (ackusativ, med artikeln), mix "{Bas} in der Soße wenden."',
  },
  {
    never: /\bbio\b|\böko|glutenfrei|\bvegan|\bveggie|pflanzlich|fleischersatz/i,
    counted: counted('de', String.raw`\b(?:pro|je) (?:Portion|Person|Teller)\s[^.]{0,24}`, 'pro|je|auf einmal|gleichzeitig|auf jede[nr]?|große?'),
    seasoning: /^((meer|tafel|speise)?salz|(schwarzer |weißer )?pfeffer|wasser)(?!\p{L})/iu,
    cooksBase: /(?<!\p{L})(Reis|Nudeln|Pasta|Kartoffeln|Spaghetti|Asianudeln)\s+(?:(?:nach|in|gut)\s+\p{L}+\s+|bissfest\s+|weich\s+|gar\s+|al dente\s+)*(kochen|garen)(?!\p{L})/iu,
    twice: /(?<!\p{L})mit\s+\{med bas\}|(?<!\p{L})auf\s+\{på bas\}|(?<!\p{L})\p{L}*(reis|nudeln|pasta|kartoffeln|brot|brötchen)\s+\{(med|på) bas\}/iu,
    agrees: [
      { re: /(?<!\p{L})(mit|zu|von|aus|bei|nach|zum|zur|dem|der|den|das|die)\s+\{(kött|bas)\}/iu, why: 'Ordet före klammern kräver en annan form: {kött} och {bas} är alltid ackusativ med artikeln', like: '{kött} zugeben' },
      { re: /\{kött\}[^.,;]*(?<!\p{L})(ist|sind|wird|werden|hat|haben|erreicht|erreichen|soll|sollte|sollten)(?!\p{L})/iu, why: NUMBER, like: '{kött} garen, bis die Kerntemperatur {grad} beträgt' },
    ],
    timed: new RegExp(String.raw`\d|minute|stunde|nacht|packung|aufkochen|zum kochen${PUT_IN}`, 'iu'),
  },
)

export const FRENCH: Tongue = tongue(
  {
    adjective: 'fransk', name: 'franska', table: 'Ciqual, den franska livsmedelstabellen',
    loose: '"viande hachée" i en taco är bœuf haché, "crème" i en gryta är crème fraîche eller crème liquide efter vad som står',
    oil: 'huile de truffe', stands: '"vin blanc" för champagne, "huile d’olive" för tryffelolja', heavy: 'crème liquide entière', light: 'crème liquide légère', cream: 'la crème', sage: 'la sauge',
    never: 'Skriv meningarna så att just den formen, med artikeln, står i alla steg: "ajoutez la sauge", aldrig "de sauge" eller sammandraget "du" och "au"',
    headings: '"Garniture", "Pâte"', beside: 'Sallad, stekt ägg, tzatziki, cornichons och annat vid sidan',
    manner: 'Skriv på enkel franska i vous-form ("Faites chauffer l’huile dans une poêle.")',
    perServing: 'formez 2 boulettes par portion', rows: '"le yaourt", "la moitié du beurre"', atOnce: 'pas plus de quatre à la fois',
    oven: '200 °C en chaleur tournante (220 °C en chaleur statique)', ovenTime: '200 °C en chaleur tournante',
    bent: '"ajoutez les tomates concassées", aldrig som de står i listan ("tomates concassées, en boîte")', butter: 'le beurre des pommes de terre',
    base: ['le riz', 'avec le riz', 'sur le riz'], baseCare: 'Det kan bli "les pâtes" lika gärna som "le pain", så inget adjektiv eller particip efter det.',
    serve: ['servez le ragoût {med bas}', 'servez le ragoût avec des pommes de terre {med bas}'],
    meat: 'le blanc de poulet',
    meatCare: 'Det kan bli maskulint, feminint, ental och flertal ("le blanc de poulet", "les cuisses de poulet"). Så ha det bara som objekt ("faites dorer {kött}"), aldrig med ett verb, adjektiv eller particip efter ("{kött} doré", "{kött} est cuit"), och syfta inte på det med le, la eller les.',
    grade: ['75 °C', 'jusqu’à ce que la température à cœur atteigne {grad}'], air: '190 °C pendant 12–16 minutes',
    notInAir: 'Gratänger, quicher, grytor och soppor', kitchens: '', itself: 'gratin dauphinois, pâtes à la carbonara, lasagnes, hamburgers, hachis parmentier, pain perdu',
    spelling: 'Franska som i Frankrike, med hårt mellanslag före : ; ! och ?, och med ’ som apostrof. Decimaltecknet är komma.',
    spoons: 'I stegen skriver du "cuillère à soupe" och "cuillère à café" om du behöver orden.', good: '"Huile de truffe", "Eau de rose"',
    soup: 'chips à la truffe är inte huile de truffe, och "Velouté d’asperges" är inte sparris', fresh: 'En färsk ört heter "Basilic frais" och en torkad "Basilic séché".',
    clips: 'serveDish "la sauce" och toppText "le parmesan" (med artikeln), mix "Mélangez {bas} avec la sauce."',
  },
  {
    never: /\bbio(logique)?\b|sans gluten|v[ée]g[ée]talien|\bvegan|\bveggie|alternative v[ée]g[ée]tale|100 ?% v[ée]g[ée]tal/i,
    counted: counted('fr', '', 'par|à la fois|en même temps|dans chaque|chacun'),
    seasoning: /^((gros )?sel|fleur de sel|poivre( (noir|blanc|moulu).*)?|eau)$/iu,
    cooksBase: /(?<!\p{L})cui(re|sez)\s+(le |les )?(riz|pâtes|nouilles|pommes de terre|spaghettis?)(?!\p{L})/iu,
    twice: /(?<!\p{L})avec\s+\{med bas\}|(?<!\p{L})sur\s+\{på bas\}|(?<!\p{L})(riz|pâtes|nouilles|pommes de terre|pain|quartiers)\s+\{(med|på) bas\}/iu,
    agrees: [{ re: /\{kött\}\s+(est|sont|soit|soient|a|ont|devient|deviennent|atteint|atteignent|commence|commencent|doit|doivent|dorée?s?|cuite?s?|coupée?s?|égouttée?s?|marinée?s?|réservée?s?)(?!\p{L})/iu, why: NUMBER, like: 'jusqu’à ce que la température à cœur atteigne {grad}' }],
    timed: new RegExp(String.raw`\d|minute|heure|une nuit|paquet|emballage|ébullition${PUT_IN}`, 'iu'),
  },
)

export const SPANISH: Tongue = tongue(
  {
    adjective: 'spansk', name: 'spanska', table: 'BEDCA, den spanska livsmedelstabellen',
    loose: '"carne picada" i en taco är carne picada de ternera, "nata" i en gryta är nata para cocinar',
    oil: 'aceite de trufa', stands: '"vino blanco" för champagne, "aceite de oliva" för tryffelolja', heavy: 'nata para montar', light: 'nata para cocinar', cream: 'la nata', sage: 'la salvia',
    never: 'Skriv meningarna så att just den formen, med artikeln, står i alla steg: "añade la salvia", aldrig "de salvia" eller sammandraget "del" och "al"',
    headings: '"Relleno", "Masa"', beside: 'Sallad, stekt ägg, tzatziki, aceitunas och annat vid sidan',
    manner: 'Skriv på enkel spanska i tú-form ("Calienta el aceite en una sartén.")',
    perServing: 'forma 2 hamburguesas por ración', rows: '"el yogur", "la mitad de la mantequilla"', atOnce: 'no más de cuatro a la vez',
    oven: '200 °C con ventilador (220 °C con calor arriba y abajo)', ovenTime: '200 °C con ventilador',
    bent: '"añade el tomate triturado", aldrig som det står i listan ("tomate triturado, lata")', butter: 'la mantequilla de las patatas',
    base: ['el arroz', 'con el arroz', 'sobre el arroz'], baseCare: 'Det kan bli "las patatas" lika gärna som "el pan", så inget adjektiv eller particip efter det.',
    serve: ['sirve el guiso {med bas}', 'sirve el guiso con patatas {med bas}'],
    meat: 'la pechuga de pollo',
    meatCare: 'Det kan bli maskulint, feminint, ental och flertal ("la pechuga de pollo", "los muslos de pollo"). Så ha det bara som objekt ("dora {kött}"), aldrig med ett verb, adjektiv eller particip efter ("{kött} dorado", "{kött} está hecho"), och syfta inte på det med lo, la, los eller las.',
    grade: ['75 °C', 'hasta que la temperatura en el centro sea de {grad}'], air: '190 °C durante 12–16 minutos',
    notInAir: 'Gratänger, empanadas, grytor och soppor', kitchens: '', itself: 'patatas gratinadas, espaguetis a la carbonara, lasaña, hamburguesas, paella, tortilla de patatas, torrijas',
    spelling: 'Spanska som i Spanien: patata, zumo, nata, gambas, judías verdes, calabacín, beicon. Decimaltecknet är komma.',
    spoons: 'I stegen skriver du "cucharada" och "cucharadita" om du behöver orden.', good: '"Aceite de trufa", "Agua de rosas"',
    soup: 'patatas fritas con trufa är inte aceite de trufa, och "Crema de espárragos" är inte sparris', fresh: 'En färsk ört heter "Albahaca fresca" och en torkad "Albahaca seca".',
    clips: 'serveDish "la salsa" och toppText "el parmesano" (med artikeln), mix "Mezcla {bas} con la salsa."',
  },
  {
    never: /ecol[óo]gic|\bbio\b|sin gluten|\bvegan|\bveggie|100 ?% vegetal|alternativa vegetal/i,
    counted: counted('es', '', 'por|cada|a la vez|en cada'),
    seasoning: /^(sal( (fina|gorda|marina))?|pimienta( (negra|blanca|molida).*)?|agua)$/iu,
    cooksBase: /(?<!\p{L})(cuece|cocer|hierve|hervir|cocina)\s+(el |la |los |las )?(arroz|pasta|fideos|patatas|espaguetis)(?!\p{L})/iu,
    twice: /(?<!\p{L})con\s+\{med bas\}|(?<!\p{L})sobre\s+\{på bas\}|(?<!\p{L})(arroz|pasta|fideos|patatas?|pan|gajos)\s+\{(med|på) bas\}/iu,
    agrees: [{ re: /\{kött\}\s+(está|están|esté|estén|es|son|sea|sean|ha|han|alcance|alcancen|quede|queden|empiece|empiecen|dorad[oa]s?|cocid[oa]s?|cortad[oa]s?|escurrid[oa]s?|reservad[oa]s?|marinad[oa]s?)(?!\p{L})/iu, why: NUMBER, like: 'hasta que la temperatura en el centro sea de {grad}' }],
    timed: new RegExp(String.raw`\d|minuto|hora|noche|paquete|envase|hervir|hierva|ebullición${PUT_IN}`, 'iu'),
  },
)

export const ITALIAN: Tongue = tongue(
  {
    adjective: 'italiensk', name: 'italienska', table: 'BDA, den italienska livsmedelstabellen',
    loose: '"macinato" i en taco är macinato di manzo, "panna" i en gryta är panna da cucina',
    oil: 'olio al tartufo', stands: '"vino bianco" för champagne, "olio d’oliva" för tryffelolja', heavy: 'panna fresca', light: 'panna da cucina', cream: 'la panna', sage: 'la salvia',
    never: 'Skriv meningarna så att just den formen, med artikeln, står i alla steg: "aggiungi la salvia", aldrig "di salvia" eller sammandraget "della" och "alla"',
    headings: '"Ripieno", "Impasto"', beside: 'Sallad, stekt ägg, tzatziki, olive och annat vid sidan',
    manner: 'Skriv på enkel italienska i tu-form ("Scalda l’olio in una padella.")',
    perServing: 'forma 2 polpette a porzione', rows: '"lo yogurt", "metà del burro"', atOnce: 'non più di quattro alla volta',
    oven: '200 °C ventilato (220 °C statico)', ovenTime: '200 °C ventilato',
    bent: '"aggiungi i pomodori pelati", aldrig som de står i listan ("pomodori pelati, in scatola")', butter: 'il burro per le patate',
    base: ['il riso', 'con il riso', 'sul riso'], baseCare: 'Det kan bli "le patate" lika gärna som "il pane", så inget adjektiv eller particip efter det.',
    serve: ['servi lo spezzatino {med bas}', 'servi lo spezzatino con le patate {med bas}'],
    meat: 'il petto di pollo',
    meatCare: 'Det kan bli maskulint, feminint, ental och flertal ("il petto di pollo", "le cosce di pollo"). Så ha det bara som objekt ("rosola {kött}"), aldrig med ett verb, adjektiv eller particip efter ("{kött} dorato", "{kött} è cotto"), och syfta inte på det med lo, la, li eller le.',
    grade: ['75 °C', 'finché la temperatura al cuore non è di {grad}'], air: '190 °C per 12–16 minuti',
    notInAir: 'Gratänger, parmigiana, grytor och soppor', kitchens: '', itself: 'spaghetti alla carbonara, lasagne, risotto, pasta al forno, hamburger, gnocchi',
    spelling: 'Italienska som i Italien, med ’ som apostrof. Decimaltecknet är komma. En pastarätt är en rätt i sig: pastan står ändå under rubriken för det rätten äts med när såsen lika gärna kunde ätas med annat.',
    spoons: 'I stegen skriver du "cucchiaio" och "cucchiaino" om du behöver orden.', good: '"Olio al tartufo", "Acqua di rose"',
    soup: 'patatine al tartufo är inte olio al tartufo, och "Vellutata di asparagi" är inte sparris', fresh: 'En färsk ört heter "Basilico fresco" och en torkad "Basilico secco".',
    clips: 'serveDish "il sugo" och toppText "il parmigiano" (med artikeln), mix "Salta {bas} nel sugo."',
  },
  {
    never: /biologic|\bbio\b|senza glutine|\bvegan|\bveggie|100 ?% vegetale|alternativa vegetale/i,
    counted: counted('it', '', String.raw`(?:a|per) (?:porzione|persona|testa)|alla volta|per volta|in ogni|ciascun`),
    seasoning: /^(sale( (fino|grosso|marino))?|pepe( (nero|bianco|macinato).*)?|acqua)$/iu,
    cooksBase: /(?<!\p{L})(cuoci|cuocere|lessa|lessare|bolli|bollire)\s+(il |la |i |le |gli )?(riso|pasta|noodles|patate|spaghetti)(?!\p{L})/iu,
    twice: /(?<!\p{L})con\s+\{med bas\}|(?<!\p{L})(su|sul|sulla|sulle|sui)\s+\{på bas\}|(?<!\p{L})(riso|pasta|noodles|patate|pane|spicchi)\s+\{(med|på) bas\}/iu,
    agrees: [{ re: /\{kött\}\s+(è|sono|sia|siano|ha|hanno|raggiunge|raggiungono|diventa|diventano|risulta|risultano|dorat[oaie]|cott[oaie]|tagliat[oaie]|scolat[oaie]|marinat[oaie])(?!\p{L})/iu, why: NUMBER, like: 'finché la temperatura al cuore non è di {grad}' }],
    timed: new RegExp(String.raw`\d|minut|\bor[ae]\b|notte|confezione|bollore|ebollizione${PUT_IN}`, 'iu'),
  },
)
