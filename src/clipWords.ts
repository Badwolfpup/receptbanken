/**
 * The clips in words: what each scene is called where one is chosen, and which look an ingredient or a word in a
 * step has. The scenes themselves are drawn in mobile/clips/ (`SCENES` in recept.mjs says what each can show).
 */
export type SceneWord = {
  label: string
  /** The tab it is under when one is chosen. */
  group: 'Förbered' | 'I skålen' | 'På spisen' | 'I ugnen' | 'På bordet'
  /** How many foods can be shown at once; absent: one. */
  many?: number
  /** What its card shows before anything is chosen. */
  sample?: string
}

export const SCENE_WORDS: Record<string, SceneWord> = {
  skala: { label: 'Skala', group: 'Förbered', sample: 'potatis' },
  skar: { label: 'Skära', group: 'Förbered', sample: 'tomat' },
  snitta: { label: 'Snitta', group: 'Förbered', sample: 'baguette' },
  hacka: { label: 'Hacka', group: 'Förbered', sample: 'orter' },
  riva: { label: 'Riva', group: 'Förbered', sample: 'morot' },
  pressa: { label: 'Pressa', group: 'Förbered', sample: 'citron' },
  knacka: { label: 'Knäcka ägg', group: 'Förbered' },
  kryddaKott: { label: 'Salta och peppra', group: 'Förbered', sample: 'kycklingfile' },
  panera: { label: 'Panera', group: 'Förbered', sample: 'fiskfile' },
  forma: { label: 'Forma', group: 'Förbered', sample: 'farsbiff' },
  blanda: { label: 'Blanda', group: 'I skålen', many: 5, sample: 'kottfars+agg+strobrod+lok' },
  vispa: { label: 'Vispa', group: 'I skålen', many: 4, sample: 'agg+mjolk' },
  doppa: { label: 'Doppa bröd i smet', group: 'I skålen' },
  skalla: { label: 'Skålla steklök', group: 'I skålen' },
  mosa: { label: 'Mosa', group: 'I skålen', sample: 'potatis' },
  fett: { label: 'Smält fettet', group: 'På spisen', sample: 'smor' },
  bryna: { label: 'Steka i bitar', group: 'På spisen', sample: 'lok' },
  stekVand: { label: 'Steka och vända', group: 'På spisen', sample: 'kycklingfile' },
  stekAgg: { label: 'Steka ägg', group: 'På spisen' },
  laggI: { label: 'Lägga i pannan', group: 'På spisen', many: 4, sample: 'lok+morot' },
  rorNer: { label: 'Röra ner', group: 'På spisen', sample: 'tomatpure' },
  hallI: { label: 'Hälla i pannan', group: 'På spisen', sample: 'gradde' },
  redning: { label: 'Vispa redning', group: 'På spisen' },
  krydda: { label: 'Krydda i pannan', group: 'På spisen' },
  puttra: { label: 'Puttra', group: 'På spisen' },
  lock: { label: 'Lägga på locket', group: 'På spisen', sample: 'notkott' },
  mixa: { label: 'Mixa slätt', group: 'På spisen', sample: 'morot' },
  koka: { label: 'Koka', group: 'På spisen', sample: 'potatis' },
  kokaAgg: { label: 'Koka ägg', group: 'På spisen' },
  sjudKorv: { label: 'Sjuda korv', group: 'På spisen' },
  varmBrod: { label: 'Värma bröd på locket', group: 'På spisen' },
  stuva: { label: 'Stuva', group: 'På spisen', many: 2, sample: 'korta-ror' },
  hallAv: { label: 'Hälla av vattnet', group: 'På spisen', sample: 'korta-ror' },
  vandNer: { label: 'Vända ner pastan', group: 'På spisen', sample: 'korta-ror' },
  pannkaka: { label: 'Steka pannkakor', group: 'På spisen' },
  ugnenPa: { label: 'Sätta på ugnen', group: 'I ugnen' },
  laggForm: { label: 'Lägga i formen', group: 'I ugnen', many: 4, sample: 'potatis' },
  laggPlat: { label: 'Lägga på plåten', group: 'I ugnen', many: 4, sample: 'klubba' },
  hallForm: { label: 'Hälla i formen', group: 'I ugnen', sample: 'gradde' },
  varva: { label: 'Varva', group: 'I ugnen', many: 4, sample: 'kottfars+lasagneplattor' },
  stro: { label: 'Strö över', group: 'I ugnen', sample: 'ost' },
  pensla: { label: 'Pensla', group: 'I ugnen', sample: 'honung' },
  iUgnen: { label: 'In i ugnen', group: 'I ugnen' },
  airfryer: { label: 'I airfryern', group: 'I ugnen', sample: 'potatis' },
  slowcooker: { label: 'I slow cookern', group: 'I ugnen', many: 3, sample: 'lok+karre' },
  mikro: { label: 'I mikron', group: 'I ugnen' },
  fyllKorv: { label: 'Fylla falukorven', group: 'I ugnen' },
  knada: { label: 'Knåda', group: 'På bordet' },
  jasa: { label: 'Jäsa', group: 'På bordet' },
  kavla: { label: 'Kavla', group: 'På bordet' },
  bre: { label: 'Bre på bröd', group: 'På bordet', sample: 'smor' },
  rulla: { label: 'Fylla och rulla', group: 'På bordet', many: 4, sample: 'kottfars+sallad+tomat' },
  draIsar: { label: 'Dra isär kött', group: 'På bordet', sample: 'flask' },
  vila: { label: 'Låta vila', group: 'På bordet', sample: 'biff' },
  laggUpp: { label: 'Lägga upp tillbehöret', group: 'På bordet', sample: 'ris' },
  hallOver: { label: 'Hälla över maten', group: 'På bordet' },
  laggUppRatt: { label: 'Lägga upp grytan', group: 'På bordet' },
  soppa: { label: 'Ösa upp soppa', group: 'På bordet', many: 5, sample: 'nudlar+kyckling+agg' },
  bygga: { label: 'Bygga på bröd', group: 'På bordet', many: 5, sample: 'hamburgerbrod+hamburgare+ost+lok' },
  limpa: { label: 'Forma en baguette', group: 'På bordet' },
  servera: { label: 'Lägga upp på tallrik', group: 'På bordet', many: 3, sample: 'biff+potatis+sallad' },
}
export const SCENE_GROUPS = ['Förbered', 'I skålen', 'På spisen', 'I ugnen', 'På bordet'] as const

/** What each look is called where one is chosen. */
export const LOOK_WORDS: Record<string, string> = {
  kottfars: 'Köttfärs', lok: 'Gul lök', rodlok: 'Rödlök', vitlok: 'Vitlök', purjolok: 'Purjolök', korv: 'Korv', svamp: 'Svamp', kyckling: 'Kyckling i bitar', paprika: 'Paprika',
  morot: 'Morot', palsternacka: 'Palsternacka', zucchini: 'Zucchini', aubergine: 'Aubergine', selleri: 'Selleri', kal: 'Kål', vitkal: 'Vitkål', broccoli: 'Broccoli', bacon: 'Bacon', notkott: 'Nötkött i bitar', flask: 'Fläskkött i bitar', rakor: 'Räkor',
  fisk: 'Vit fisk i bitar', laxbit: 'Lax i bitar', lax: 'Lax', tofu: 'Tofu', potatis: 'Potatis', sotpotatis: 'Sötpotatis', rotfrukter: 'Rotfrukter', tomat: 'Tomat', gurka: 'Gurka', sallad: 'Sallad', spenat: 'Spenat',
  bonor: 'Bönor', linser: 'Linser', majs: 'Majs', artor: 'Ärtor', fetaost: 'Fetaost', notter: 'Nötter', orter: 'Färska örter', ost: 'Ost', parmesan: 'Parmesan', lasagneplattor: 'Lasagneplattor',
  agg: 'Ägg', aggvita: 'Äggvita', smor: 'Smör', yoghurt: 'Yoghurt', 'creme-fraiche': 'Crème fraiche', majonnas: 'Majonnäs', ketchup: 'Ketchup', senap: 'Senap', tomatpure: 'Tomatpuré', currypasta: 'Currypasta', honung: 'Honung', jordnotssmor: 'Jordnötssmör',
  mjol: 'Mjöl', socker: 'Socker', strobrod: 'Ströbröd', kakao: 'Kakao', kryddor: 'Kryddor', paprikapulver: 'Paprikapulver', curry: 'Curry', gurkmeja: 'Gurkmeja',
  gradde: 'Grädde', mjolk: 'Mjölk', kokosmjolk: 'Kokosmjölk', vatten: 'Vatten', buljong: 'Buljong', 'krossade-tomater': 'Krossade tomater', olja: 'Olja', soja: 'Soja', vin: 'Rödvin', 'vitt-vin': 'Vitt vin', citron: 'Citron', lime: 'Lime', apelsin: 'Apelsin', apple: 'Äpple', sas: 'Sås',
  ris: 'Ris', 'korta-ror': 'Kort pasta', brod: 'Bröd',
  kycklingfile: 'Kycklingfilé', klubba: 'Kycklingklubba', laxfile: 'Laxfilé', fiskfile: 'Fiskfilé', biff: 'Biff', flaskkotlett: 'Fläskkotlett', farsbiff: 'Färsbiff', kottbulle: 'Köttbulle', schnitzel: 'Schnitzel',
  morotsbit: 'Morot i bitar', zucchinibit: 'Zucchini i bitar', potatistarning: 'Potatis i tärningar', pommes: 'Pommes frites', steklok: 'Steklök', salladslok: 'Salladslök', rodbeta: 'Rödbeta', rodbetor: 'Rödbetor i bitar', ingefara: 'Ingefära', oliver: 'Oliver', avokado: 'Avokado', banan: 'Banan', chips: 'Chips', haricots: 'Haricots verts', pakchoi: 'Pak choi', dragetkott: 'Draget kött',
  lingon: 'Lingon', bbq: 'BBQ-sås', mos: 'Potatismos', jast: 'Torrjäst', kanelsocker: 'Kanel och socker', smet: 'Smet', aggsmet: 'Äggsmet', langpasta: 'Lång pasta', nudlar: 'Nudlar',
  medaljong: 'Fläskfilé i skivor', karre: 'Fläskkarré, hel', hamburgare: 'Hamburgare', blodpudding: 'Blodpudding', 'sotpotatis-halva': 'Sötpotatis, halvor', 'sotpotatis-nedat': 'Sötpotatis, halvor nedåt', brodskiva: 'Brödskiva', farsmacka: 'Macka med färs', falukorv: 'Falukorv, hel', baguette: 'Baguette', baguettedeg: 'Baguettedeg', tortilla: 'Tortilla', hamburgerbrod: 'Hamburgerbröd', korvbrod: 'Korvbröd', stektagg: 'Stekt ägg',
}

/**
 * From a word in a step or an ingredient's name to its looks, the likeliest first: a scene takes the first it can
 * show (a whole filé in the pan, pieces when it is cut up). The first line that fits decides; an empty one is a word
 * that would otherwise be taken for something it is not.
 */
const LOOKS: readonly (readonly [RegExp, readonly string[]])[] = [
  // Not food to be shown, or not drawn, though the end of the word says otherwise.
  [/^(lök|vitlöks|chili|selleri|kyckling|grönsaks|svamp|paprika|curry|tomat|ingefärs|grill|taco|fisk|kött|ört|citron|sesam)?(pulver|krydda|kryddan|kryddmix|kryddblandning|kryddblandningen)$/, ['kryddor']],
  [/^(salt|saltet|peppar|pepparn|svartpeppar|vitpeppar|flingsalt|havssalt|sallad(s|)lök.*|knipplök.*|gräslök.*)$/, []],
  [/^(vitlöks|dragon|sesam|tryffel|chili|vit)?(såsen|sås|dressingen|dressing|röran|röra|smeten|smet|degen|deg|fyllningen|fyllning|skyn|marinaden|marinad|glasyren|glasyr|spadet|soppan|grytan|gratängen)$/, []],
  [/buljong(en|er)?$|^fond(en)?$|fond(en)?$/, ['buljong']],
  [/(köttbull(ar|arna|e)|järpar(na)?|bullar(na)?)$/, ['kottbulle']],
  [/^(pann|hamburgar|färs)?(biffar|biffarna|burgare|burgarna|hamburgare|hamburgarna|färsbiffar|pannbiffar|puckar)$/, ['farsbiff']],
  [/schnitz(el|lar|larna|eln)$/, ['schnitzel']],
  [/(^|[a-zåäö])färs(en)?$/, ['kottfars']],
  [/^kyckling(klubb|ben|lår|ving).*filé.*$|^kycklinglårfilé.*$/, ['kycklingfile', 'kyckling']],
  [/^kyckling(klubb|ben|lår|vingar|vingarna|delar|delarna).*$|^klubbor(na)?$/, ['klubba']],
  [/^(majs)?kyckling(bröst|filé|filéer|filéerna|filén|en|bröstfilé.*)?$|^kalkonfilé.*$/, ['kycklingfile', 'kyckling']],
  [/^kycklingbitar(na)?$/, ['kyckling']],
  [/^(lax|laxen|laxfilé.*|laxsida.*|laxbitar.*|laxkub.*)$/, ['laxfile', 'lax', 'laxbit']],
  [/^(torsk|sej|kolja|fisk|spätta|rödspätta)(en|an|n)?(rygg.*|filé.*|bitar.*|block.*|kub.*)?$|^torskrygg.*$/, ['fiskfile', 'fisk']],
  [/^(räk|jätteräk|tigerräk|scampi)(or|orna|)$/, ['rakor']],
  [/^(fläsk)?kotlett(er|erna|en)?$|^fläskkotlett.*$/, ['flaskkotlett', 'flask']],
  [/^(fläsk|fläsket)$/, ['flask']],
  [/^(fläskfilé.*|fläskkarré.*|fläskytterfilé.*|karré.*|kassler.*|skinka|skinkan)$/, ['flaskkotlett', 'flask']],
  [/^(bacon|baconet|sidfläsk.*|stekfläsk.*|pancetta.*|guanciale.*)$/, ['bacon']],
  [/^(ryggbiff|entrecote|entrecôte|oxfilé|lövbiff|flankstek|biff|biffstek)(ar|arna|en|n|er|erna)?$/, ['biff', 'notkott']],
  [/^(högrev|grytbitar|nötkött|oxbringa|oxkind|fransyska|märgpipa|bog|älgkött|lammkött|lammgrytbitar|grytkött|renskav)(en|et|arna|n|erna|er)?$/, ['notkott']],
  [/^(falu|varm|grill|prins|frukost|bratwurst|isterband|chorizo|salsiccia|tjock)?korv(en|ar|arna|bitar|bitarna|skivor|skivorna|strimlor)?$|^falukorv.*$|^chorizo(n)?$|^salsiccia(n)?$/, ['korv']],
  [/^röd(a)?(lök|lökar|löken|lökarna|lökringar)$/, ['rodlok', 'lok']],
  [/^vitlök(en|sklyft.*|ar|arna)?$/, ['vitlok']],
  [/^(purjo|purjon|purjolök.*)$/, ['purjolok']],
  [/^steklök(en|ar|arna)?$/, ['steklok', 'lok']],
  [/^(gul|scharlottens|schalottens|schalotten|bananschalotten|silver|)lök(en|ar|arna|hack|ringar)?$/, ['lok']],
  [/^(champinjon|kantarell|svamp|karljohan|shiitake|portabello|ostronskivling|portobello)(er|erna|en|ar|arna|svamp.*)?$/, ['svamp']],
  [/^(röd|gul|grön|spets|)paprik(a|an|or|orna|orna)$|^paprikastrimlor(na)?$/, ['paprika']],
  [/^(paprikapulver|paprikapulvret)$/, ['paprikapulver']],
  [/^mor(ot|oten|ötter|ötterna)$/, ['morot']],
  [/^palsternack(a|an|or|orna)$/, ['palsternacka', 'rotfrukter']],
  [/^rödbet.*$/, ['rodbeta', 'rodbetor', 'rotfrukter']],
  [/^(rotfrukt.*|rotsaker(na)?|kålrot.*|rotselleri.*)$/, ['rotfrukter']],
  [/^(zucchini|zucchinin|squash|squashen)$/, ['zucchini']],
  [/^auberginer?(na|n)?$/, ['aubergine']],
  [/^(blek|stjälk)?selleri(n|stjälk.*|t)?$/, ['selleri']],
  [/^(spets|vit)kål(en|shuvud.*)?$|^kål(en)?$/, ['vitkal', 'kal']],
  [/^(grön|svart|savoj|salladskål|kina)?kål(en)?$/, ['kal']],
  [/^broccoli(n|buketter.*)?$/, ['broccoli']],
  [/^sötpotatis(en|ar|arna)?$/, ['sotpotatis']],
  [/^(färsk|bak|mandel|små|del)?potatis(en|ar|arna|bitar|bitarna|klyft.*|skivor|skivorna|tärning.*|kuber.*)?$|^klyftpotatis(en)?$/, ['potatis']],
  [/^(körsbärs|kvist|cocktail|plommon|biff|små)?tomat(er|erna|en|bitar)?$/, ['tomat']],
  [/^tomatpur[ée](n|en)?$/, ['tomatpure']],
  [/^(passata|passatan|tomatkross|tomatkrossen|krosstomat.*|tomatsås|tomatsåsen)$/, ['krossade-tomater']],
  [/^(slang)?gurk(a|an|or|orna)$/, ['gurka']],
  [/^(sallad|salladen|romansallad.*|isbergssallad.*|ruccola|ruccolan|rucola|salladsblad.*|salladsmix.*|mache.*)$/, ['sallad']],
  [/^(bladspenat|spenat|babyspenat)(en)?$/, ['spenat']],
  [/^(kidney|vita|svarta|haricots|borlotti|cannellini|)?bönor(na)?$|^kikärt(or|er|orna|erna)$/, ['bonor']],
  [/^linser(na)?$/, ['linser']],
  [/^majs(en|korn.*)?$/, ['majs']],
  [/^(gröna|sockerärt|)?ärt(or|er|orna|erna)$/, ['artor']],
  [/^(feta|fetaost)(n|en)?$/, ['fetaost']],
  [/^(parmesan|parmesanen|parmesanost.*|pecorino.*|grana.*)$/, ['parmesan', 'ost']],
  [/^(väster|präst|hushålls|herrgårds|cheddar|mozzarella|gruyère|gratäng|grevé|gouda|ädel)?ost(en)?$|^(mozzarella|cheddar|gruyère|västerbottensost|halloumi)(n|en|osten)?$/, ['ost']],
  [/^(val|hassel|jord|cashew|pinje)?nöt(ter|terna)$|^mandel(n|spån)?$|^pinjenötter.*$/, ['notter']],
  [/^(persilj|basilik|koriander|dill|timjan|rosmarin|salvi|oregano|mynt|körvel|dragon|ört|kryddört)(a|an|n|en|er|erna|or|orna|blad.*|kvist.*)?$/, ['orter']],
  [/^ägg(en|et)?$/, ['agg']],
  [/^äggvit(a|an|or|orna)$/, ['aggvita']],
  [/^äggul(a|an|or|orna)$/, ['agg']],
  [/^(jordnötssmör)(et)?$/, ['jordnotssmor']],
  [/^(matfett|smör|smöret|margarin|margarinet)$/, ['smor']],
  [/^(raps|oliv|sol|mat|kokos|solros|sesam|)olj(a|an)$|^olivolja.*$/, ['olja']],
  [/^(mat|gräsk|turkisk|vanilj|)?yoghurt(en)?$|^(kvarg|kvargen|kesella|kesellan)$/, ['yoghurt']],
  [/^(gräddfil|gräddfilen|fraiche|fraichen|färskost|färskosten|philadelphia.*)$/, ['creme-fraiche']],
  [/^majonnäs(en)?$/, ['majonnas']],
  [/^ketchup(en)?$/, ['ketchup']],
  [/^(dijon|dijonsenap|senap)(en)?$/, ['senap']],
  [/^(curry|currypast)(an|a)$/, ['currypasta']],
  [/^curry(n|pulver|pulvret)?$/, ['curry']],
  [/^gurkmeja(n)?$/, ['gurkmeja']],
  [/^honung(en)?$|^(lönn)?sirap(en)?$/, ['honung']],
  [/^(vete|potatis|majs|råg|)?mjöl(et)?$|^maizena(n)?$|^majsstärkelse(n)?$/, ['mjol']],
  [/^(strö|farin|florsocker|rå|muscovado|)?socker$|^sockret$/, ['socker']],
  [/^(ströbröd|panko|skorpmjöl)(et|n)?$/, ['strobrod']],
  [/^kakao(n)?$/, ['kakao']],
  [/^(spiskummin|kanel|cayennepeppar|garam|masala|sambal|chiliflakes|tacokrydda|ras|kryddor|kryddorna|nejlika|kardemumma|koriandrfrön|ingefära|ingefäran)$/, ['kryddor']],
  [/^(visp|mat|matlagnings|kokos)?grädde(n)?$/, ['gradde']],
  [/^kokosmjölk(en)?$/, ['kokosmjolk']],
  [/^(mjölk|mjölken|filmjölk|filmjölken)$/, ['mjolk']],
  [/^vatt(en|net)$/, ['vatten']],
  [/^(japansk|ljus|kinesisk|)?soja(n|sås|såsen)?$/, ['soja']],
  [/^(röd)?vin(et)?$/, ['vin']],
  [/^vittvin$/, ['vitt-vin']],
  [/^citron(en|saft|saften|juice|er|erna)?$/, ['citron']],
  [/^lime(n|saft|saften|juice|frukt.*)?$/, ['lime', 'citron']],
  [/^apelsin(en|er|erna|juice|saft|saften)?$/, ['apelsin']],
  [/^äpp(le|let|len|lena)$/, ['apple']],
  [/^(jasmin|basmati|lång|rå|)ris(et)?$/, ['ris']],
  [/^(pasta|pastan|penne|pennen|rigatoni|fusilli|makaroner|makaronerna|farfalle)$/, ['korta-ror']],
  [/^(spag(h)?et+i|linguine|tagliatelle|fettuccine|pappardelle|bucatini)(n|er)?$/, ['langpasta']],
  [/^(ägg|ris|glas|ramen|udon|)?nudlar(na)?$/, ['nudlar']],
  [/^(pommes|stripsen|strips)$/, ['pommes']],
  [/^banan(en|er|erna)?$/, ['banan']],
  [/^avokado(n|r|er|erna)?$/, ['avokado']],
  [/^oliver(na)?$/, ['oliver']],
  [/^haricots$/, ['haricots']],
  [/^blodpudding(en)?$/, ['blodpudding']],
  [/^tortill(a|an|or|orna)$/, ['tortilla']],
  [/^hamburgerbröd(et|en)?$/, ['hamburgerbrod']],
  [/^korvbröd(et|en)?$/, ['korvbrod']],
  [/^lasagneplattor(na)?$/, ['lasagneplattor']],
  [/^tofu(n)?$/, ['tofu']],
  [/^(bröd|brödet|bröden|limpa|limpan|baguette|baguetten|ciabatta|brödskivor|brödskivorna|toast)$/, ['brod']],
]

/** The looks of one word, the likeliest first; null for a word that is no food known here. */
export function looksOfWord(word: string): readonly string[] | null {
  const w = word.toLowerCase()
  return LOOKS.find(([re]) => re.test(w))?.[1] ?? null
}

/** The looks of an ingredient by its name: "Krossade tomater", "Vispgrädde 40 %", "Kycklingfilé, strimlad". */
export function looksOfName(name: string): readonly string[] {
  const n = name.toLowerCase()
  if (/krossade tomater|finkrossade|passerade tomater/.test(n)) return ['krossade-tomater']
  if (/crème fraiche|creme fraiche/.test(n)) return ['creme-fraiche']
  if (/vitt? (matlagnings)?vin/.test(n)) return ['vitt-vin']
  if (/malen|mald|torkad (basilika|timjan|oregano|rosmarin|dill|persilja)/.test(n)) return ['kryddor']
  for (const word of n.split(/[^\p{L}é]+/u)) {
    const looks = word.length > 1 ? looksOfWord(word) : null
    if (looks?.length) return looks
  }
  return []
}

/** What a food is made into: by hand it may be shown so, though its name does not say it. */
const BECOMES: Readonly<Record<string, readonly string[]>> = {
  kottfars: ['farsbiff', 'hamburgare', 'kottbulle', 'farsmacka'], potatis: ['potatistarning', 'pommes', 'mos'], morot: ['morotsbit'], zucchini: ['zucchinibit'],
  sotpotatis: ['sotpotatis-halva', 'sotpotatis-nedat'], flaskkotlett: ['medaljong', 'karre', 'dragetkott'], kyckling: ['dragetkott'], notkott: ['dragetkott'], korv: ['falukorv'],
  agg: ['stektagg', 'aggsmet', 'smet'], mjol: ['smet', 'baguettedeg', 'baguette', 'brod'], brod: ['brodskiva', 'baguette', 'farsmacka'],
}
/** Names the reading of steps leaves alone, since there it would guess: here nothing is guessed, the user points. */
const ALSO: readonly (readonly [RegExp, readonly string[]])[] = [
  [/ingefära/, ['ingefara']], [/salladslök/, ['salladslok']], [/pak ?choi/, ['pakchoi']], [/lingon/, ['lingon']], [/bbq/, ['bbq']], [/jäst/, ['jast']], [/^kanel/, ['kanelsocker', 'kryddor']],
  [/currypasta|gochujang/, ['currypasta']], [/paprikapulver/, ['paprikapulver', 'kryddor']], [/currypulver/, ['curry', 'kryddor']], [/buljong/, ['buljong']], [/salt$|peppar/, ['kryddor']],
  [/ost$|^mozzarella|^cheddar/, ['ost']], [/dressing|rhode island|remoulad/, ['majonnas']], [/ketchup|chilisås/, ['ketchup']], [/sås$/, ['sas']], [/gräddfil|fraiche/, ['creme-fraiche']], [/tomat/, ['krossade-tomater']],
  [/bröd|fralla|ciabatta/, ['brod', 'brodskiva', 'baguette', 'farsmacka']], [/^chips/, ['chips']], [/kål$/, ['kal']],
]
/** What an ingredient is called by, also where the reading of steps would not guess. */
export function looksByName(name: string): string[] {
  return [...new Set([...looksOfName(name), ...ALSO.filter(([re]) => re.test(name.toLowerCase())).flatMap(([, looks]) => looks)])]
}
/** Every look an ingredient can be shown with when the user chooses the clip, the likeliest first. */
export function looksToChoose(name: string): string[] {
  return [...new Set([...looksByName(name), ...looksOfName(name).flatMap((l) => BECOMES[l] ?? [])])]
}
