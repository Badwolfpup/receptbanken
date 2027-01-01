import type { LineWords } from '../lineWords.ts'

const each = (words: string, unit: string, factor = 1): [string, readonly [string, number]][] => words.split(' ').map((w) => [w.replaceAll('_', ' '), [unit, factor]])

/** "cuillère à soupe", "c. à s.", "cuil. à café bombée": every way the two spoons are written. */
const spoons = (ends: readonly string[], unit: string, factor = 1): [string, readonly [string, number]][] =>
  ['cuillère à', 'cuillères à', 'cuillerée à', 'cuillerées à', 'cuil. à', 'cuil à', 'cuill. à', 'c. à', 'c à', 'c.à', 'cas']
    .flatMap((start) => (start === 'cas' ? [] : ends.flatMap((end) => ['', ' rase', ' rases', ' bombée', ' bombées'].map((how) => `${start} ${end}${how}`))))
    .map((said) => [said, [unit, factor]])

/** How a French recipe writes its lines. */
export const FR_LINES: LineWords = {
  units: Object.fromEntries([
    ...each('g gr gramme grammes', 'g'), ...each('kg kilo kilos kilogramme kilogrammes', 'kg'),
    ...each('ml millilitre millilitres', 'ml'), ...each('cl centilitre centilitres', 'cl'), ...each('dl décilitre décilitres', 'ml', 100), ...each('l litre litres', 'l'),
    ...spoons(['soupe', 's'], 'msk'), ...spoons(['café', 'c', 'thé'], 'tsk'), ...spoons(['dessert'], 'tsk', 2),
    ...each('càs c.à.s cs cuillère cuillères cuillerée cuillerées', 'msk'), ...each('càc c.à.c cac cc', 'tsk'),
    ...each('pincée pincées', 'nypa'), ...each('trait traits goutte gouttes', 'skvätt'), ...each('poignée poignées', 'näve'),
    ...each('gousse gousses', 'klyfta'), ...each('tranche tranches', 'skiva'), ...each('branche branches tige tiges', 'stjälk'), ...each('brin brins', 'kvist'), ...each('feuille feuilles', 'blad'),
    ...each('botte bottes bouquet bouquets', 'knippe'), ...each('tête têtes', 'huvud'), ...each('boîte boîtes bocal bocaux conserve', 'burk'), ...each('pot pots', 'ml', 125),
    ...each('paquet paquets barquette barquettes brique briques briquette briquettes tablette tablettes rouleau rouleaux', 'paket'), ...each('sachet sachets', 'påse'), ...each('bouteille bouteilles', 'flaska'),
    ...each('morceau morceaux', 'bit'), ...each('plaque plaques', 'ark'), ...each('cube cubes', 'st'), ...each('douzaine douzaines', 'st', 12), ...each('cm', 'cm'),
    ...each('verre verres', 'ml', 200), ...each('tasse tasses', 'ml', 250), ...each('bol bols', 'ml', 350), ...each('louche louches', 'ml', 100),
    ...each('portion portions', 'port'),
  ]),
  numbers: {
    un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, douze: 12, quelques: 3,
    'un demi': 0.5, 'une demi': 0.5, demi: 0.5, 'une demie': 0.5, 'un quart de': 0.25, 'un tiers de': 0.33, 'une dizaine de': 10,
  },
  about: 'environ|env\\.?|à peu près|un peu (?:de |d’)|facultatif ?:?|optionnel ?:?',
  sizes: 'gros|grosse|grosses|petit|petite|petits|petites|belle|belles|beau|beaux|bonne|bonnes|bon|bons|grand|grande|grands|grandes|moyen|moyenne|généreuse|généreuses',
  of: 'de la |de l’|du |des |de |d’',
  range: 'à|ou',
  holding: 'de|à',
  headFirst: true,
  per: '(?<!\\p{L})(?:chacun|chacune|pièce)(?!\\p{L})',
  or: /\s(?:ou|et\/ou|pour|selon|environ|type|de préférence|par exemple|au choix)\s.*$/i,
  and: 'et',
  squeezed: /^(?:(?:le|les|un|\d) )?(zeste et (?:le )?jus|jus et (?:le )?zeste|jus|zestes?)(?: finement)?(?: râpés?)? (?:de |d’)(.+)$/i,
  peelOnly: /\bzestes?\b(?!.*\bjus\b)/i,
  dried: /(?<!\p{L})(?:séchée?s?|secs?|sèches?|déshydratée?s?)(?!\p{L})/iu,
  fresh: /(?<!\p{L})(?:frais|fraîches?)(?!\p{L})/iu,
  kept: /(?<!\p{L})(?:boîtes?|conserve|bocal|bocaux)(?!\p{L})/iu,
  /** Put before a name nobody has: "1 cuillère à café de cumin" is ground cumin. A herb said alone is the fresh one by its aliases. */
  spooned: ['séché', 'séchée', 'moulu', 'moulue', 'en poudre'],
  bunched: [],
  tinned: ['en boîte', 'en conserve', 'au naturel', 'pelées', 'en bocal'],
  describes: new Set(
    ('frais fraîche fraîches séché séchée séchés séchées sec sèche surgelé surgelée surgelés surgelées haché hachée hachés hachées émincé émincée émincés émincées coupé coupée coupés coupées ciselé ciselée ciselés ciselées ' +
      'râpé râpée râpés râpées pelé pelée pelés pelées épluché épluchée épluchés épluchées épépiné épépinés égoutté égouttée égouttés égouttées rincé rincés rincées fondu fondue mou molle ramolli ramollie pommade tiède tièdes froid froide chaud chaude bouillant bouillante ' +
      'gros grosse grosses petit petite petits petites moyen moyenne moyens moyennes beau belle beaux belles bon bonne grand grande bien mûr mûre mûrs mûres bio entier entière entiers entières pressé pressés battu battus battue tamisé tamisée dénoyauté dénoyautés dénoyautées ' +
      'décortiqué décortiquées cru crue crus crues cuit cuite cuits cuites désossé désossés écrasé écrasés écrasée taillé taillés fin fine fins fines finement grossièrement fraîchement doux douce environ préalablement facultatif ' +
      'dés rondelles lamelles morceaux cubes quartiers bâtonnets julienne demi demie moitié de du des d la le les l en à au aux et un une peu quelques sans avec peau os pépins noyau température ambiante goût convenance saison service décor').split(' '),
  ),
  cut: /\s(?:(?:très |bien |finement |grossièrement |fraîchement |préalablement )+\p{L}+|coupée?s?|ciselée?s?|émincée?s?|épluchée?s?|épépinée?s?|égouttée?s?|rincée?s?|ramollie?s?|battue?s?|tamisée?s?|piquée?s?|en (?:petits |gros |fines |fins |belles )?(?:dés|rondelles|lamelles|morceaux|cubes|quartiers|julienne|bâtonnets|tranches|brunoise)|à température ambiante|pour (?:le|la|les|servir|décorer))(?!\p{L})/giu,
  counted: { poulet: 'Poulet entier', dind: 'Dinde entière', canard: 'Canard entier', pintad: 'Pintade', caill: 'Caille' },
  /** What a word alone means in a French kitchen, by the good's name. */
  same: {
    huile: 'Huile de tournesol', 'huile végétale': 'Huile de colza', 'filet d’huile': 'Huile de tournesol', 'filet d’huile d’olive': 'Huile d’olive', 'filet de vinaigre': 'Vinaigre de vin', 'filet de vinaigre balsamique': 'Vinaigre balsamique',
    'noix de beurre': 'Beurre doux', 'noisette de beurre': 'Beurre doux', garni: 'Bouquet garni', crème: 'Crème liquide entière', 'crème fraîche liquide': 'Crème liquide entière', bouillon: 'Bouillon de légumes en cube', 'bouillon de poule': 'Bouillon de poule en cube',
    vin: 'Vin blanc', chocolat: 'Chocolat noir', fromage: 'Emmental', 'levure de boulanger': 'Levure boulangère sèche', 'levure boulangère': 'Levure boulangère sèche', 'blanc de poireau': 'Poireau', 'vert de poireau': 'Poireau',
    poulet: 'Blanc de poulet', bœuf: 'Bœuf à bourguignon', veau: 'Sauté de veau', porc: 'Sauté de porc', agneau: 'Sauté d’agneau', poisson: 'Colin d’Alaska surgelé', 'poisson blanc': 'Cabillaud', pain: 'Pain de campagne', semoule: 'Semoule de blé fine',
    'pâte de curry': 'Pâte de curry rouge', nouilles: 'Nouilles aux œufs', 'noix de coco': 'Noix de coco râpée', pépites: 'Pépites de chocolat', concentré: 'Concentré de tomate', sauge: 'Sauge fraîche', steak: 'Rumsteck', viande: 'Bœuf haché',
    champignon: 'Champignons de Paris', salade: 'Laitue', 'jus de citron': 'Citron', 'citron non traité': 'Citron', 'orange non traitée': 'Orange', sucre: 'Sucre', 'sucre fin': 'Sucre', 'piment doux': 'Paprika', lardon: 'Lardons fumés',
  },
  uncounted: /\b(?:genievre|fleur d ?oranger|combava|sumac|zaatar|nigelle|oignons frits|gochujang|sauce sweet chili)\b/i,
  notFood: /(?<!\p{L})(?:papier (?:cuisson|sulfurisé|aluminium)|film (?:alimentaire|étirable)|pics? (?:à brochettes?|en bois)|piques? (?:à brochettes?|en bois)|brochettes? en bois|ficelle (?:de cuisine|alimentaire)|caissettes?|cure-dents?)(?!\p{L})/iu,
  slip: /^(?:gros |fleur de )?(?:sel|poivre)\b/i,
  /** A line with no number that names a part. */
  headings: /^(?:pour servir|pour (?:la |le |les |l’).{3,40}|(?:la |le )?(?:sauce|marinade|vinaigrette|pâte|garniture|glaçage|appareil|crème|finition|dressage|décoration|farce|accompagnement))$/i,
  serving: /^(?:pour (?:le )?servi(?:r|ce)|pour (?:l’)?accompagne(?:r|ment)|(?:en )?accompagnement|service)$/i,
  ingredients: /^(?:les )?ingrédients?(?: .{0,30})?$|^il vous faut$/i,
  page: {
    how: /^(?:la )?(?:préparation|recette|étapes|instructions|réalisation)\b.{0,30}$/i,
    ingredients: /^(?:les )?ingrédients|^il vous faut/i,
    serves: /(?:pour|portions?|parts?)\D{0,4}(\d+)|(\d+)(?: ?(?:à|-) ?\d+)? ?(?:personnes|portions|parts|pers\.?)/i,
    servesLine: /^(?:pour \d|portions|parts|nombre de personnes)/i,
  },
}
