/**
 * What the AI is told, and how its answer is checked, in each language (2026-12-31). The rules themselves are the ones
 * tried in Swedish (recipe.ts, clips.ts, goods.ts), and stay in Swedish: here is only what is another where the recipe is
 * to be in another language, for another kitchen's measures and another country's shops. German, French, Spanish and
 * Italian are in tongues.ts.
 */
import { language, type Language } from '../../src/language.ts'
import { FRENCH, GERMAN, ITALIAN, SPANISH } from './tongues.ts'

export type Tongue = {
  /** Put in the rules' place, word for word: what is there is never told as well. */
  instead: readonly (readonly [was: string, now: string])[]
  /** Last among the rules. */
  also: string
  /** For a vara that is not in the list. */
  units: readonly string[]
  /** What an original in another language is to be made into. */
  translate: string
  /** For the question that picks among hits (goods.ts), and for the clips (clips.ts). */
  picks: readonly (readonly [string, string])[]
  clips: string
  /** Never bought, so never shown among the hits. */
  never: RegExp
  /** A number of pieces in a step: "8 biffar", "två ägg". Times, degrees, "per portion" and "åt gången" are right. */
  counted: RegExp
  /** No step need name it. */
  seasoning: RegExp
  /** The base cooked, which the program sees to. */
  cooksBase: RegExp
  /** The base said twice. */
  twice: RegExp
  /** What is not right for every meat or base that may be put in, with why and how it may be said instead: a verb only for one, a German dative. */
  agrees: readonly { re: RegExp; why: string; like: string }[]
  /** A step that says how long, or that the packet does. */
  timed: RegExp
}

const SWEDISH: Tongue = {
  instead: [],
  also: '',
  units: ['g', 'dl', 'msk', 'tsk', 'krm', 'st', 'klyfta'],
  translate: 'Är det på ett annat språk översätter du det, och räknar om måtten till svenska.',
  picks: [],
  clips: '',
  never: /\beko\b|ekologisk|\bkrav\b|glutenfri|\bveg(o|an|ansk)|växtbaserad/i,
  counted: /(?<![\d–,-])(\d+(?:[.,]\d+)?|en halv|två|tre|fyra|fem|sex|sju|åtta|tio|tolv)\s+(g|gram|kg|dl|msk|tsk|krm|liter|st|klyftor|ägg|äggulor|bitar|biffar|bullar|köttbullar|filéer|skivor|portioner|tallrikar|delar|lökar|morötter|burkar|bröd|tortillas)\b(?!\s+(per|i taget|åt gången|på varje|till varje|stora som))/iu,
  seasoning: /^(salt|svartpeppar|vatten)/i,
  cooksBase: /\bkok(a|ar|as)\s+(\p{L}+\s+)?(riset|pastan|nudlarna|potatisen|spaghettin)\b/iu,
  twice: /\bmed\s+\{med bas\}|\bpå\s+\{på bas\}|(ris|pasta|nudla|potatis|bröd|klyft)\p{L}*\s+\{(med|på) bas\}/iu,
  agrees: [],
  timed: /\d|minut|förpackning|paketet|koka upp|\{(ugnstid|airtid|sjudtid|stektid)\}/iu,
}

const ENGLISH: Tongue = {
  instead: [
    ['i en svensk receptbank', 'i en brittisk receptbank. Reglerna är på svenska, men receptet skrivs på brittisk engelska'],
    ['"färs" i en taco är köttfärs, "grädde" i en gryta är matlagningsgrädde', '"mince" i en taco är beef mince, "cream" i en gryta är oftast single eller double cream efter vad som står'],
    ['search är det kortaste svenska ord man hittar den med i en butik, utan mängd och beskrivning: "tryffelolja"', 'search är det kortaste engelska ord man hittar den med i en brittisk butik, utan mängd och beskrivning: "truffle oil"'],
    ['"vin" för champagne, "olivolja" för tryffelolja', '"wine" för champagne, "olive oil" för tryffelolja'],
    ['Du tar en lättare vara för kaloriernas skull (matlagningsgrädde för vispgrädde)', 'Du tar en lättare vara för kaloriernas skull (single cream för double cream)'],
    ['word är ordet för used i stegen, i bestämd form: "salvian"', 'word är ordet för used i stegen, utan "the": "sage"'],
    ['Kan samma ord stå för båda ("grädden")', 'Kan samma ord stå för båda ("cream")'],
    ['kött i g, lök och paprika i st, grädde i dl, kryddor i tsk eller krm', 'kött i g, lök och paprika i st, grädde och mjölk i ml, kryddor i tsk'],
    ['matlagningsgrädde i stället för vispgrädde, lite mindre ost', 'single cream i stället för double cream, lite mindre ost'],
    ['har varje del en rubrik: "Gryta", "Marinad", "Sås"', 'har varje del en rubrik. "Marinad", "Sås" och "Tillbehör" skriver du precis så, på svenska, eftersom programmet översätter dem. Alla andra rubriker är på engelska: "Filling", "Topping"'],
    ['Sallad, stekt ägg, tzatziki, lingon och annat vid sidan', 'Sallad, stekt ägg, tzatziki, chutney och annat vid sidan'],
    ['Skriv på enkel svenska i du-form', 'Skriv på enkel brittisk engelska i uppmaningsform ("Heat the oil")'],
    ['Säg det per portion ("forma 2 biffar per portion"), eller peka på raden ("yoghurten", "hälften av smöret"). Tider, temperaturer och "högst fyra åt gången" får stå.', 'Säg det per portion ("shape 2 patties per serving"), eller peka på raden ("the yoghurt", "half the butter"). Tider, temperaturer och "no more than four at a time" får stå.'],
    ['Ugnen skrivs "200° varmluft (220° över-/undervärme)", alltså 20–25° högre inom parentes. Säger originalet bara en temperatur är det vanlig ugnsvärme, och då sänker du 20–25° för varmluften.', 'Ugnen skrivs "200°C (180°C fan, gas 6)". Säger originalet bara en temperatur är det vanlig ugnsvärme, och varmluften ("fan") är 20° lägre. Grader i Fahrenheit räknar du om.'],
    ['"finhacka de inlagda rödbetorna", aldrig som de står i listan ("rödbetor, skivade")', '"add the chopped tomatoes", aldrig som de står i listan ("chicken thighs, boneless")'],
    ['säg vilken: "smöret till potatisen"', 'säg vilken: "the butter for the potatoes"'],
    ['Skriv i stället {bas}, som blir "riset", {med bas}, som blir "med riset", eller {på bas}, som blir "på riset". Så "servera grytan {med bas}", aldrig "servera grytan med potatisen {med bas}".', 'Skriv i stället {bas}, som blir "the rice", {med bas}, som blir "with the rice", eller {på bas}, som blir "on the rice". Orden inom klammer skriver du på svenska, precis som här. Så "serve the stew {med bas}", aldrig "serve the stew with {med bas}".'],
    ['{kött} eller {Kött} ("kycklingfilén") i stället för namnet, {den} för den/dem, {skär} för hela meningen som skär det i bitar, {grad} för kärntemperaturen ("72°", så skriv "tills {kött} är {grad} inuti"), och {ugnstid} (vid 200° varmluft)', '{kött} eller {Kött} ("the chicken breast", med "the") i stället för namnet, {den} för it/them, {skär} för hela meningen som skär det i bitar, {grad} för kärntemperaturen ("75°C", så skriv "until the temperature inside {kött} is {grad}"). Namnet kan bli både "the chicken breast" och "the chicken thighs", så skriv aldrig ett verb direkt efter det ("{kött} is", "{kött} reaches"), utan "fry {kött} until golden", och {ugnstid} (vid 200°C fan, som skrivs "220°C (200°C fan, gas 7)")'],
    ['{airtid} ger köttets grader och tid ("190° i 12–16 minuter")', '{airtid} ger köttets grader och tid ("190°C for 12–16 minutes")'],
    ['Gratänger, grytor, soppor och ugnspannkaka', 'Gratänger, pajer, grytor och soppor'],
    ['(husman, italienskt, asiatiskt, indiskt, franskt, grekiskt, amerikanskt, tex-mex)', '(brittiskt, italienskt, asiatiskt, indiskt, franskt, grekiskt, amerikanskt, tex-mex). Taggarna skriver du på svenska precis som här, eftersom programmet översätter dem'],
    ['Det gäller inte när det är själva rätten: potatisgratäng, pasta carbonara, lasagne, hamburgare, fattiga riddare.', 'Det gäller inte när det är själva rätten: potato gratin, pasta carbonara, lasagne, burgare, beans on toast.'],
  ],
  also: `

# Språket
- Allt som syns för den som lagar är på brittisk engelska: title, description, cuisine, steps, airfryerSteps, notes, name i missing, from, to, used, word och otherWord, och namnet i other. Brittiska ord och stavning: courgette, aubergine, coriander, spring onion, prawns, mince, grill, tin, flavour.
- Enheterna heter msk för tablespoon (15 ml), tsk för teaspoon (5 ml), klyfta för clove och st för en hel. Skriv dem så i unit. I stegen skriver du "tablespoon" och "teaspoon" om du behöver orden.
- Amerikanska cups och ounces räknas om till g eller ml efter vad varan väger.`,
  units: ['g', 'ml', 'msk', 'tsk', 'st', 'klyfta'],
  translate: 'Är det på ett annat språk än engelska översätter du det till brittisk engelska. Räkna om amerikanska och andra mått till gram och milliliter.',
  picks: [
    ['i en svensk receptbank', 'i en brittisk receptbank'],
    ['tryffelchips är inte tryffelolja, och "Soppa sparris" är inte sparris', 'truffle crisps är inte truffle oil, och "Asparagus soup" är inte sparris'],
    ['Finns varan bara under ett vidare namn hos Livsmedelsverket', 'Finns varan bara under ett vidare namn i CoFID, den brittiska livsmedelstabellen'],
    ['Träffar från Willys går före dem från Citygross, och svenska före USDA', 'Träffar från CoFID och brittiska butiker går före USDA'],
    ['den vanligaste sorten, helst Garant, i vanlig storlek', 'den vanligaste sorten, helst butikens egen, i vanlig storlek'],
    ['vad varan heter på svenska, kort, i ental och utan märke, som den kallas i receptet: "Tryffelolja", "Rosenvatten". En färsk ört heter "Färsk …".', 'vad varan heter på brittisk engelska, kort, i ental och utan märke eller butik, som den kallas i receptet: "Truffle oil", "Rose water". En färsk ört heter "Fresh …" och en torkad "Dried …".'],
    ['högst tre andra svenska ord', 'högst tre andra engelska ord'],
    ['enheterna man mäter den i när man lagar mat, den vanligaste först', 'enheterna man mäter den i när man lagar mat, den vanligaste först (msk är tablespoon, tsk teaspoon, klyfta clove, st en hel)'],
    ['vad en deciliter ungefär väger, om den mäts i dl, msk, tsk eller krm', 'vad 100 ml ungefär väger, om den mäts i ml, msk eller tsk'],
  ],
  clips: `

# Språket
- Receptet är på brittisk engelska, och de små stegen, serveDish, toppText och mix skrivs på samma språk: serveDish "the sauce", toppText "the parmesan", mix "Toss {bas} in the sauce." Bestämd form är "the". Ord inom klammer står kvar på svenska.`,
  never: /\borganic\b|gluten[- ]free|\bvegan\b|\bveggie\b|plant[- ]based|meat[- ]free/i,
  counted: /(?<![\d–.,-])(\d+(?:[.,]\d+)?|half an?|two|three|four|five|six|seven|eight|ten|twelve)\s+(g|grams?|kg|ml|tbsp|tsp|tablespoons?|teaspoons?|litres?|cloves|eggs?|yolks|pieces|patties|burgers|balls|meatballs|fillets|slices|servings|plates|parts|onions|carrots|tins|loaves|tortillas|wraps)\b(?!\s+(per|each|at a time|for each|on each|the size))/iu,
  seasoning: /^((sea |table )?salt|(ground )?(black |white )?pepper|water)$/i,
  cooksBase: /\b(boil|cook|simmer)\s+(the\s+)?(\p{L}+\s+)?(rice|pasta|noodles|potatoes|spaghetti)\b(?!\s+sauce)/iu,
  twice: /\bwith\s+\{med bas\}|\b(on|over)\s+\{på bas\}|\b(rice|pasta|noodle|potato|bread|wedge)\p{L}*\s+\{(med|på) bas\}/iu,
  agrees: [{ re: /\{kött\}\s+(?:is|are|was|were|has|have|reach(?:es)?|looks?|turns?|feels?|starts?|needs?|becomes?|gets?)\b/iu, why: 'Verbet efter {kött} passar inte både ental och flertal', like: 'until the temperature inside {kött} is {grad}' }],
  timed: /\d|minute|hour|overnight|pack(et)?\b|(to|to the|to a) boil|\{(ugnstid|airtid|sjudtid|stektid)\}/iu,
}

const TONGUES: Readonly<Record<Language, Tongue>> = { sv: SWEDISH, en: ENGLISH, de: GERMAN, fr: FRENCH, es: SPANISH, it: ITALIAN }
export const tongueOf = (of: Language = language()): Tongue => TONGUES[of]

/** The Swedish rules with what is another in this language. What is to be exchanged must be there: a rule changed in one place is changed in both. */
export function told(rules: string, instead: Tongue['instead']): string {
  return instead.reduce((text, [was, now]) => {
    if (!text.includes(was)) throw new Error(`Regeln finns inte längre: ${was}`)
    return text.replace(was, () => now)
  }, rules)
}
