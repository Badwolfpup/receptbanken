/**
 * What recipes call things, against what the bank and Livsmedelsverket call them, and what things
 * weigh when a recipe only counts them. Used by propose.ts; anything taken from the weights is
 * marked as guessed for the user.
 */

/** "hasselnötter" and "hasselnöt", "tomater" and "tomat": endings off, a doubled last letter single. */
export const stem = (w: string): string =>
  w.length < 4 ? w : w.replace(/nudel$/, 'nudl').replace(/^(\w{3,}?)(?:arna|orna|erna|ar|or|er|na|en|et|n|a|e)$/, '$1').replace(/([a-z])\1$/, '$1')

/** "bananer" and "banan": the ending comes off one of them or both. */
export const sameWord = (a: string, b: string): boolean => a === b || stem(a) === stem(b) || (a.length > 3 && b.length > 3 && (stem(a) === b || a === stem(b)))

/** "vitloksklyftor" as vitlok, "basilikablad" as basilika: how it is counted, written into its name. */
export const withoutPart = (w: string): string => w.replace(/^(\w{3,}?)s?(?:klyft(?:a|or)|kvist(?:ar)?|blad|huvud(?:en)?|frukt(?:er)?|stjalk(?:ar)?|tarning(?:ar)?|knippe|kruka|karnor)$/, '$1')

/** Its entry in one of the lists below, in the singular or the plural. */
export function listed(dict: Readonly<Record<string, Known>>, name: string): Known | undefined {
  if (dict[name]) return dict[name]
  const words = name.split(' ')
  const key = Object.keys(dict).find((k) => {
    const said = k.split(' ')
    return said.length === words.length && said.every((w, i) => sameWord(w, words[i]!))
  })
  return key === undefined ? undefined : dict[key]
}

/** `name` is what a food out of the table is saved as, when the recipe's own word would be odd. */
export type Known = { saved: string } | { slv: number; name?: string }

/** The same thing under another name. Keys are plain(). */
export const SAME: Readonly<Record<string, Known>> = {
  'rott vin': { saved: 'rodvin' },
  olja: { saved: 'rapsolja' },
  matolja: { saved: 'rapsolja' },
  'neutral olja': { saved: 'rapsolja' },
  flingsalt: { saved: 'salt' },
  havssalt: { saved: 'salt' },
  chili: { saved: 'rod-chili' },
  chilifrukt: { saved: 'rod-chili' },
  'rod chilifrukt': { saved: 'rod-chili' },
  'roda chilifrukter': { saved: 'rod-chili' },
  'rod chilipeppar': { saved: 'rod-chili' },
  chilipeppar: { saved: 'rod-chili' },
  chiliflingor: { saved: 'chiliflakes' },
  blandfars: { saved: 'kottfars' },
  kottfars: { saved: 'kottfars' },
  creme: { saved: 'creme-fraiche-32' },
  'creme fraiche': { saved: 'creme-fraiche-32' },
  philadelphiaost: { saved: 'laktosfri-original-21' },
  gradde: { saved: 'vispgradde' },
  koksgradde: { saved: 'matgradde' },
  mjolk: { saved: 'standardmjolk' },
  vanilj: { saved: 'vanillinsocker' },
  majskorn: { saved: 'majs' },
  sallad: { saved: 'isbergssallad' },
  hogrev: { saved: 'hogrev' },
  notkott: { saved: 'hogrev' },
  grytbitar: { saved: 'hogrev' },
  sidflask: { saved: 'sidflask' },
  'inlagd rodbeta': { saved: 'rodbetor-skivade-felix' },
  'kruttad persilja': { saved: 'persilja' },
  bladpersilja: { saved: 'persilja' },
  oregano: { saved: 'oregano-torkad' },
  timjan: { saved: 'timjan-torkad' },
  dragon: { saved: 'dragon-torkad' },
  ingefara: { saved: 'farsk-ingefara' },
  salladslok: { saved: 'salladslok' },
  // With no "färsk" on it a herb in the list is the dried one; by the bunch or the gram the recipe means the fresh.
  basilika: { slv: 379 },
  dill: { saved: 'dill' },
  persilja: { saved: 'persilja' },
  mynta: { saved: 'mynta' },
  graslok: { saved: 'graslok' },
  citrongras: { saved: 'citrongras' },
  sesamfro: { slv: 1573 },
  sesamfron: { slv: 1573 },
  selleri: { slv: 292 },
  torsk: { slv: 1246, name: 'Torsk' },
  torskfile: { slv: 1246, name: 'Torsk' },
  torskrygg: { slv: 1246, name: 'Torsk' },
  ryggbiff: { slv: 946, name: 'Ryggbiff' },
  wokbiff: { slv: 946, name: 'Ryggbiff' },
  sej: { slv: 1202, name: 'Sej' },
  sejfile: { slv: 1202, name: 'Sej' },
  kolja: { slv: 1237, name: 'Kolja' },
  koljafile: { slv: 1237, name: 'Kolja' },
  kraftstjartar: { slv: 6168, name: 'Kräftstjärtar' },
  rakor: { slv: 1395, name: 'Räkor' },
  'cream cheese': { saved: 'laktosfri-original-21' },
  linser: { saved: 'roda-linser' },
  tomatpassata: { saved: 'passerade-tomater' },
  passata: { saved: 'passerade-tomater' },
  'passerad tomat': { saved: 'passerade-tomater' },
  'malen vitpeppar': { saved: 'vitpeppar' },
  rodbetor: { saved: 'rodbeta' },
  'inlagda rodbetor': { saved: 'rodbetor-skivade-felix' },
  spaghetti: { saved: 'pasta' },
  penne: { saved: 'pasta' },
  tagliatelle: { saved: 'pasta' },
  makaroner: { saved: 'pasta' },
  fusilli: { saved: 'pasta' },
  linguine: { saved: 'pasta' },
  'taco kryddmix': { saved: 'tacokrydda' },
  notfars: { saved: 'notfars' },
  flaskfars: { saved: 'flaskfars' },
  'kyckling minutfile': { saved: 'kycklingfile' },
  minutfile: { saved: 'kycklingfile' },
  worcestersas: { saved: 'worcestershiresas' },
  worcester: { saved: 'worcestershiresas' },
  pankostrobrod: { saved: 'strobrod' },
  panko: { saved: 'strobrod' },
  bifftomat: { saved: 'tomat' },
  kvisttomat: { saved: 'tomat' },
  parmesanost: { saved: 'parmesan' },
  kardemumma: { saved: 'kardemumma-malen' },
  matyoghurt: { saved: 'grekisk-yoghurt' },
  'turkisk yoghurt': { saved: 'grekisk-yoghurt' },
  citron: { saved: 'citron' },
  vinager: { saved: 'vitvinsvinager' },
  mjol: { saved: 'vetemjol' },
  limesaft: { saved: 'limejuice' },
  vetetortilla: { saved: 'tortilla' },
  bittermandel: { saved: 'mandel' },
  'pak soi': { saved: 'pak-choi' },
  'bok choy': { saved: 'pak-choi' },
  sardell: { slv: 1270, name: 'Sardeller' },
  sardellfile: { slv: 1270, name: 'Sardeller' },
  whisky: { slv: 1926, name: 'Whisky' },
  citronsaft: { saved: 'citron' },
}

/** Near enough to cook and count with, but not the same: marked for the user. */
export const LIKE: Readonly<Record<string, Known>> = {
  spetspaprika: { saved: 'rod-paprika' },
  toastbrod: { saved: 'rostbrod' },
  salladsmix: { saved: 'isbergssallad' },
  kaffegradde: { saved: 'matgradde' },
  gronsaksfond: { saved: 'buljongtarning-gronsaker' },
  biff: { slv: 946, name: 'Ryggbiff' },
  lovbiff: { slv: 946, name: 'Ryggbiff' },
  'vit fisk': { slv: 1246, name: 'Torsk' },
  'vit fiskfile': { slv: 1246, name: 'Torsk' },
  fiskfile: { slv: 1246, name: 'Torsk' },
  musslor: { slv: 1385, name: 'Blåmusslor' },
  blamusslor: { slv: 1385, name: 'Blåmusslor' },
  fiskbuljong: { saved: 'buljongtarning' },
  fiskbuljongtarning: { saved: 'buljongtarning' },
  matlagningsvin: { saved: 'rodvin' },
  formfranska: { saved: 'rostbrod' },
  formbrod: { saved: 'rostbrod' },
  schalottenlok: { saved: 'gul-lok' },
  bananschalottenlok: { saved: 'gul-lok' },
  kycklingbuljong: { saved: 'buljongtarning-hons' },
  honsbuljong: { saved: 'buljongtarning-hons' },
  gronsaksbuljong: { saved: 'buljongtarning-gronsaker' },
  kottbuljong: { saved: 'buljongtarning' },
  oxbuljong: { saved: 'buljongtarning' },
  kalvbuljong: { saved: 'buljongtarning' },
  viltfond: { saved: 'kalvfond' },
  oxfond: { saved: 'kalvfond' },
  kycklingfond: { saved: 'kalvfond' },
  saltgurka: { saved: 'smorgasgurka-garant' },
  lime: { saved: 'limejuice' },
  apelsinjuice: { slv: 559 },
  appeljuice: { slv: 659 },
  appelmust: { slv: 659 },
  rodvinsvinager: { saved: 'vitvinsvinager' },
  risvinager: { saved: 'sushivinager-spicefield' },
  algstek: { saved: 'hogrev' },
  rostbiff: { saved: 'hogrev' },
  guanciale: { saved: 'pancetta' },
  cognac: { saved: 'rodvin' },
  rasocker: { saved: 'strosocker' },
  'japanskt ris': { saved: 'jasminris' },
  chilipulver: { saved: 'chiliflakes' },
  kokosgradde: { saved: 'kokosmjolk' },
  innanlar: { saved: 'hogrev' },
  oliver: { saved: 'svarta-oliver' },
  'gron currypasta': { saved: 'rod-currypasta' },
  'rimmad lax': { saved: 'lax' },
  gemsallad: { saved: 'romansallad' },
  hjartsallad: { saved: 'romansallad' },
  salladshuvud: { saved: 'isbergssallad' },
  orter: { saved: 'persilja' },
  'farska orter': { saved: 'persilja' },
  bonor: { saved: 'kidneybonor' },
  kycklinghjarta: { saved: 'kycklinglever' },
  sake: { slv: 1908, name: 'Vitt vin' },
  mirin: { slv: 1908, name: 'Vitt vin' },
  jordnotsolja: { saved: 'rapsolja' },
  frityrolja: { saved: 'rapsolja' },
}

/** Spices nobody has saved: a spoonful is worth neither a question nor a calorie, so they are told in the note. */
export const UNCOUNTED = /\b(sumak|kummin|enbar|nori|(?!taco)\w+krydd(?:a|mix)|ras el hanout|saffran|muskot|muskotnot|fankalsfro|anis|stjarnanis|nejlik|zaatar|kaffirlimeblad|limeblad|rosmarin|salvia|mejram|korvel|libbsticka|isop)/

/** Says how it was cut or what state it is in, not what it is. */
export const DESCRIBES = new Set(
  'farsk farska fryst frysta torkad torkade malen malet mald nymalen kallpressad tunna hackad hackade finhackad finhackade grovhackad riven rivet finriven grovriven skivad skivade tarnad tarnade strimlad strimlade pressad pressade kokt kokta okokt okokta rokt stor stora liten sma medelstor medelstora mellanstor ca cirka flytande delikatess benfri benfria skinnfri ekologisk ekologiska svensk svenska svenskt god goda extra zeta garant arla ko koket fast fasta mjolig mjoliga mortlad mortlade knaperstekt tinad tinade koket strimlat tarnat hackat pressat rokta'.split(' '),
)

/** What may stand after a food's own name in Livsmedelsverket's table without it being another food. */
export const TABLE_EXTRAS = new Set('ra farsk torkad torkade okokt u m skal konserv fett ca skinn benfri'.split(' '))

/** Grams of a measure that is not one, when the pack does not say. */
export const MEASURE: Readonly<Record<string, number>> = {
  burk: 390, forp: 200, forpackning: 200, frp: 200, pkt: 200, paket: 200, pase: 30, tub: 175, flaska: 250, ask: 250,
  tarning: 10, bit: 15, knippe: 25, bunt: 25, kruka: 20, nave: 20, nypa: 0.5, ark: 3, skiva: 20, klyfta: 5, stjalk: 40,
  kvist: 1, blad: 0.5, huvud: 400, klick: 10, skvatt: 10,
}

/** The kitchens as this bank's tags say them. */
export const KITCHEN: Readonly<Record<string, string>> = {
  thailandsk: 'asiatiskt', husmanskost: 'husman', 'tex mex': 'tex-mex', texmex: 'tex-mex', usa: 'amerikanskt',
  svensk: 'husman', nordisk: 'husman', italiensk: 'italienskt', asiatisk: 'asiatiskt', thai: 'asiatiskt', kinesisk: 'asiatiskt',
  japansk: 'asiatiskt', koreansk: 'asiatiskt', indisk: 'indiskt', fransk: 'franskt', grekisk: 'grekiskt',
  amerikansk: 'amerikanskt', mexikansk: 'tex-mex',
}
