import type { LineWords } from '../lineWords.ts'

const each = (words: string, unit: string, factor = 1): [string, readonly [string, number]][] => words.split(' ').map((w) => [w.replaceAll('_', ' '), [unit, factor]])

/** How a British recipe writes its lines, and an American one, whose cups and ounces are turned into millilitres and grams. */
export const EN_LINES: LineWords = {
  units: Object.fromEntries([
    ...each('g gm gr gram grams gramme grammes', 'g'), ...each('kg kilo kilos kilogram kilograms', 'kg'), ...each('oz ounce ounces', 'g', 28.35), ...each('lb lbs pound pounds', 'g', 453.6),
    ...each('ml millilitre millilitres milliliter milliliters', 'ml'), ...each('cl', 'cl'), ...each('l litre litres liter liters', 'l'), ...each('fl_oz fluid_ounce fluid_ounces', 'ml', 28.4), ...each('pint pints pt', 'ml', 568), ...each('cup cups', 'ml', 240),
    ...each('tbsp tbsps tbs tablespoon tablespoons tablespoonful', 'msk'), ...each('tsp tsps teaspoon teaspoons', 'tsk'), ...each('dessertspoon dessertspoons dsp', 'tsk', 2), ...each('pinch pinches', 'nypa'), ...each('dash dashes splash splashes drizzle glug', 'skvätt'),
    ...each('handful handfuls', 'näve'), ...each('knob knobs', 'klick'), ...each('clove cloves', 'klyfta'), ...each('slice slices rasher rashers', 'skiva'), ...each('stick sticks stalk stalks rib ribs', 'stjälk'), ...each('sprig sprigs', 'kvist'), ...each('leaf leaves', 'blad'),
    ...each('bunch bunches', 'knippe'), ...each('head heads bulb bulbs', 'huvud'), ...each('tin tins can cans jar jars', 'burk'), ...each('pack packs packet packets pouch pouches punnet punnets carton cartons', 'paket'), ...each('sachet sachets bag bags', 'påse'), ...each('bottle bottles', 'flaska'),
    ...each('piece pieces', 'bit'), ...each('sheet sheets', 'ark'), ...each('cube cubes', 'st'), ...each('cm', 'cm'), ...each('inch inches in', 'cm', 2.5), ...each('portion portions serving servings', 'port'),
  ]),
  numbers: { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, 'a dozen': 12, 'half a dozen': 6, 'half a': 0.5, 'half an': 0.5, half: 0.5, 'a few': 3, 'a couple of': 2, 'a quarter of a': 0.25 },
  about: 'about|approx\\.?|approximately|around|roughly|optional:?',
  /** Between the number and its measure: "1 heaped tbsp", "a small handful", "a 5cm piece". */
  sizes: 'heaped|level|rounded|scant|generous|good|large|small|medium|big|thick|thin|slim|thumb-sized|thumb-size|full',
  of: 'of (?:the )?',
  range: 'to|or',
  per: '(?<!\\p{L})(?:each|per)(?!\\p{L})',
  or: /\s(?:or|and\/or|plus|for|to|from|with|mixed with|such as|like|about|approx)\s.*$/i,
  and: 'and',
  squeezed: /^(?:the )?(?:finely )?(?:grated )?(juice|zest and juice|juice and zest|zest|rind)(?: of|:)? (.+)$/i,
  peelOnly: /\b(?:zest|rind|peel)\b(?!.*\bjuice\b)/i,
  dried: /\b(?:dried|dry)\b/i,
  fresh: /\bfresh(?:ly)?\b|\bcoriander leaves\b/i,
  kept: /\b(?:tins?|tinned|cans?|canned)\b/i,
  /** Put before a name nobody has: "2 tsp cumin" is ground cumin, "a handful of basil" fresh basil. */
  spooned: ['dried', 'ground'],
  bunched: ['fresh'],
  tinned: ['tinned'],
  describes: new Set(
    ('fresh freshly dried dry frozen tinned canned chopped finely roughly coarsely thinly thickly sliced diced grated crushed minced peeled deseeded trimmed halved quartered shredded torn melted softened soft cold warm hot boiling lukewarm room temperature beaten lightly large small medium big ripe ' +
      'organic free range boneless skinless skin on bone lean good quality best cooked uncooked raw ready made plus extra virgin whole unwaxed cubed cut into chunks strips pieces wedges rinsed drained washed picked toasted roasted ground tin can jar pack packet bag pouch piece leaf handful of the a an your favourite british mild ' +
      'approx about around each heaped level rounded generous few little some bite sized thumb new unsalted salted fine coarse crumbled stoned pitted fillet baby lean-only').split(' '),
  ),
  cut: /\s(?:(?:very |freshly |finely |roughly |coarsely |thinly |thickly |lightly |well )*(?:chopped|sliced|diced|grated|crushed|minced|peeled|deseeded|trimmed|halved|quartered|shredded|torn|melted|softened|beaten|picked|sifted|rinsed|drained|washed|toasted|crumbled|stoned|zested|juiced|mashed|cubed|cooked|separated|defrosted|thawed|bashed|bruised|scrubbed|cored|podded|squeezed|whisked|snipped|cut|left)(?=$|\s+(?:and|into|in|to|or|then|on|with|very|finely|roughly|lengthways|widthways|at|but|if|whole)\b)|leaves (?:picked|only|and stalks)\b|at room temperature\b)/gi,
  counted: { chicken: 'Whole chicken', turkey: 'Turkey', duck: 'Whole duck' },
  /** What a word alone means in a British kitchen, by the good's name. */
  same: {
    'pasta shape': 'Pasta', 'dried pasta': 'Pasta', olive: 'Black olives', 'pitted olive': 'Black olives', 'pancetta cube': 'Pancetta', 'diced pancetta': 'Pancetta', lardon: 'Bacon lardons', 'fennel bulb': 'Fennel', 'mixed herb': 'Mixed herbs', 'italian herb': 'Mixed herbs', stout: 'Beer', ale: 'Beer', guinness: 'Beer', lager: 'Beer',
    'ground beef': 'Beef mince, 12% fat', 'beef mince': 'Beef mince, 12% fat', 'ground meat': 'Beef mince, 12% fat', 'full fat milk': 'Whole milk', vegetable: 'Vegetable oil', 'tikka masala paste': 'Curry paste, tikka or balti', 'curry paste': 'Curry paste, tikka or balti', 'red curry paste': 'Thai red curry paste', 'green curry paste': 'Thai green curry paste',
    'chicken tikka masala paste': 'Curry paste, tikka or balti', 'korma paste': 'Curry paste, tikka or balti', 'puy lentil': 'Green lentils', 'coriander leaf': 'Fresh coriander', basil: 'Fresh basil', 'thai basil': 'Fresh basil', 'crusty bread': 'White bread, sliced',
    oil: 'Vegetable oil', milk: 'Semi-skimmed milk', cream: 'Double cream', pepper: 'Black pepper', 'black peppercorn': 'Black pepper', flour: 'Plain flour', rice: 'Long-grain rice', noodle: 'Egg noodles', bread: 'White bread, sliced', cheese: 'Cheddar',
    chicken: 'Chicken breast', beef: 'Diced stewing beef', pork: 'Diced pork', lamb: 'Diced lamb', sausage: 'Pork sausages', prawn: 'King prawns, raw', salmon: 'Salmon fillet', cod: 'Cod fillet', haddock: 'Haddock fillet', tuna: 'Tuna in spring water', bacon: 'Streaky bacon', ham: 'Ham', steak: 'Sirloin steak',
    'chicken stock': 'Chicken stock cube', 'beef stock': 'Beef stock cube', 'lamb stock': 'Beef stock cube', 'vegetable stock': 'Vegetable stock cube', 'fish stock': 'Fish stock cube', stock: 'Vegetable stock cube', 'stock cube': 'Vegetable stock cube', 'vegetable bouillon': 'Vegetable stock cube', 'vegetable bouillon powder': 'Vegetable stock cube',
    lettuce: 'Iceberg lettuce', yoghurt: 'Natural yoghurt', yogurt: 'Natural yoghurt', 'plain yoghurt': 'Natural yoghurt', chilli: 'Red chilli', chili: 'Red chilli', 'red chili': 'Red chilli', lentil: 'Red lentils', vinegar: 'White wine vinegar', wine: 'White wine', 'sherry vinegar': 'Red wine vinegar', ginger: 'Fresh ginger', 'root ginger': 'Fresh ginger',
    'ginger root': 'Fresh ginger', mustard: 'Dijon mustard', tortilla: 'Flour tortillas', wrap: 'Flour tortillas', bun: 'Burger buns', mushroom: 'Mushrooms', tomato: 'Tomato', cabbage: 'White cabbage', egg: 'Eggs', nut: 'Mixed nuts', margarine: 'Margarine spread', shallot: 'Shallot', soy: 'Soy sauce', soya: 'Soy sauce', 'soya sauce': 'Soy sauce',
    'bicarb': 'Bicarbonate of soda', yeast: 'Dried yeast', 'light brown sugar': 'Soft brown sugar', 'dark brown sugar': 'Soft brown sugar', 'light muscovado sugar': 'Soft brown sugar', 'dark muscovado sugar': 'Soft brown sugar', 'golden caster sugar': 'Caster sugar', treacle: 'Black treacle', vanilla: 'Vanilla extract', 'vanilla essence': 'Vanilla extract', coconut: 'Desiccated coconut',
    cocoa: 'Cocoa powder', chocolate: 'Dark chocolate', 'chinese five spice': 'Mixed spice', 'five spice': 'Mixed spice', 'parmigiano reggiano': 'Parmesan', 'spring green': 'Green cabbage', 'cumin seed': 'Ground cumin', 'coriander seed': 'Ground coriander', cumin: 'Ground cumin', cardamom: 'Ground cardamom', 'chilli flake': 'Chilli flakes', 'baby spinach': 'Spinach', 'mixed dried herb': 'Mixed herbs',
    'vermicelli': 'Rice noodles', 'worcester sauce': 'Worcestershire sauce', 'kecap manis': 'Soy sauce', 'mirin': 'White wine', sherry: 'White wine', 'monterey jack': 'Cheddar', tabasco: 'Hot pepper sauce', 'plum tomato': 'Plum tomatoes', 'chicken thigh': 'Chicken thighs, bone-in', 'mince': 'Beef mince, 12% fat', 'white fish': 'Cod fillet',
  },
  uncounted: /\b(?:sumac|za'?atar|juniper|nori|star anise|caraway|anise|fenugreek|cardamom pods?|curry leaves|(?:lime|makrut|kaffir) leaves|(?:kaffir|makrut) lime|annatto|asafoetida|nigella|celery salt|mace|cloves)\b/i,
  notFood: /\b(?:baking (?:paper|parchment)|kitchen (?:foil|paper)|greaseproof|parchment paper|skewers?|cocktail sticks?|toothpicks?|string|paper cases)\b/i,
  slip: /^(?:sea |table )?(?:salt|pepper)\b/i,
  /** A line with no number that names a part. */
  headings: /^(?:to serve|serving suggestions?|for the .{3,40}|(?:the )?(?:sauce|marinade|dressing|dough|pastry|filling|topping|garnish|glaze|icing|salad|base|rub|salsa|crumble))$/i,
  serving: /^(?:(?:for |to )serv(?:e|ing)|serving suggestions?|sides?)$/i,
  ingredients: /^(?:the )?ingredients(?: list)?$|^you(?:’|')?ll need$|^you will need$/i,
  page: {
    how: /^(?:(?:the )?method|instructions|directions|preparation(?: method)?|steps|how to (?:make|cook))\b.{0,30}$/i,
    ingredients: /^(?:the )?ingredients|^you(?:’|')?(?:ll| will) need/i,
    serves: /(?:serves|makes|servings|yield)\D{0,4}(\d+)|(\d+)(?:[-–]\d+)? ?(?:servings|people)/i,
    servesLine: /^(?:serves|makes|servings|yield)\b/i,
  },
}
