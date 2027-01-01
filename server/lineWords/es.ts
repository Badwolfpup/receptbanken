import type { LineWords } from '../lineWords.ts'

const each = (words: string, unit: string, factor = 1): [string, readonly [string, number]][] => words.split(' ').map((w) => [w.replaceAll('_', ' '), [unit, factor]])

/** How a Spanish recipe writes its lines. */
export const ES_LINES: LineWords = {
  units: Object.fromEntries([
    ...each('g gr grs gramo gramos', 'g'), ...each('kg kilo kilos kilogramo kilogramos', 'kg'), ...each('ml mililitro mililitros cc', 'ml'), ...each('cl', 'cl'), ...each('dl', 'ml', 100), ...each('l litro litros', 'l'),
    ...each('cucharada cucharadas cda cdas cucharada_sopera cucharadas_soperas cucharada_colmada cucharadas_colmadas cucharada_rasa cucharadas_rasas cuchara_sopera cucharas_soperas', 'msk'),
    ...each('cucharadita cucharaditas cdta cdtas cdita cditas cucharadita_de_café cucharaditas_de_café cucharada_de_café cucharadas_de_café cucharadita_rasa cucharadita_colmada', 'tsk'),
    ...each('cucharada_de_postre cucharadas_de_postre cucharadita_de_postre cucharaditas_de_postre', 'tsk', 2),
    ...each('taza tazas', 'ml', 250), ...each('vaso vasos', 'ml', 200), ...each('vasito vasitos copa copas cucharón cucharones cazo cazos', 'ml', 100), ...each('copita copitas chupito chupitos', 'ml', 50),
    ...each('lámina_de', 'paket'), ...each('medida medidas', 'ml', 125), ...each('pizca pizcas pellizco pellizcos', 'nypa'), ...each('chorro chorros chorrito chorritos chorreón chorrreón golpe', 'skvätt'), ...each('puñado puñados', 'näve'), ...each('nuez_de nueces_de', 'klick'),
    ...each('diente dientes', 'klyfta'), ...each('loncha lonchas lonja lonjas rodaja rodajas rebanada rebanadas', 'skiva'), ...each('rama ramas tallo tallos', 'stjälk'), ...each('ramita ramitas', 'kvist'), ...each('hoja hojas', 'blad'),
    ...each('manojo manojos ramillete ramilletes', 'knippe'), ...each('cabeza cabezas', 'huvud'), ...each('lata latas bote botes tarro tarros frasco frascos', 'burk'), ...each('paquete paquetes tarrina tarrinas brik briks envase envases caja cajas', 'paket'), ...each('sobre sobres bolsa bolsas', 'påse'), ...each('botella botellas botellín botellines', 'flaska'),
    ...each('trozo trozos pedazo pedazos onza onzas', 'bit'), ...each('lámina láminas plancha planchas', 'ark'), ...each('unidad unidades ud uds', 'st'), ...each('cm', 'cm'), ...each('ración raciones', 'port'),
    // Longer than the measure and with nothing after it, so the whole of it is the thing's name.
    ...each('rama_de_canela ramas_de_canela ramita_de_canela ramitas_de_canela', 'st'),
  ]),
  numbers: { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12, 'una docena de': 12, 'media docena de': 6, 'un cuarto de': 0.25, 'tres cuartos de': 0.75, 'un par de': 2, medio: 0.5, media: 0.5, 'unas pocas': 3, 'unos pocos': 3 },
  about: 'aproximadamente|aprox\\.?|unos(?= \\d)|unas(?= \\d)|cerca de|alrededor de|opcional:?',
  sizes: 'buen|buena|buenos|buenas|gran|generoso|generosa|pequeño|pequeña',
  of: 'de la |de los |de las |del |de |d’',
  range: 'a|o',
  holding: 'de',
  headFirst: true,
  per: '(?<!\\p{L})(?:cada uno|cada una|cada|c/u)(?!\\p{L})',
  or: /\s(?:o|y\/o|u|al gusto|a gusto|c\/s|c\.s\.|cantidad (?:necesaria|suficiente)|la cantidad necesaria|opcional(?:mente)?|a ser posible|preferiblemente|mejor|por ejemplo|para (?:freír|servir|decorar|espolvorear|acompañar|pintar|engrasar|rebozar|adornar|el|la|los|las)|a temperatura ambiente|del tiempo|de buena calidad|al punto de sal)(?:\s.*)?$/i,
  and: 'y',
  squeezed: /^(?:el |la )?(zumo y (?:la )?ralladura|ralladura y (?:el )?zumo|zumo|jugo|ralladura|piel|cáscara) de ((?:\d|un |una |medio |media |dos ).+)$/i,
  peelOnly: /(?<!\p{L})(?:ralladura|piel|cáscara)(?!\p{L})(?!.*(?<!\p{L})zumo(?!\p{L}))(?<!sin (?:la )?piel)(?<!con (?:la |su )?piel)/iu,
  dried: /(?<!\p{L})(?:sec[oa]s?|en polvo|molid[oa]s?)(?!\p{L})/iu,
  fresh: /(?<!\p{L})fresc[oa]s?(?!\p{L})/iu,
  kept: /(?<!\p{L})(?:lata|latas|bote|botes|en conserva|enlatad[oa]s?|cocid[oa]s?)(?!\p{L})/iu,
  spooned: ['seco', 'seca', 'molido', 'molida'],
  /** None: it is tried on every name, and would make any cheese fresh cheese and any sausage fresh sausage. */
  bunched: [],
  sprigged: ['fresco', 'fresca'],
  tinned: ['cocido', 'cocida', 'en conserva'],
  describes: new Set(
    ('fresco fresca frescos frescas seco seca secos secas molido molida picado picada picados picadas troceado troceada troceados troceadas cortado cortada cortados cortadas pelado pelada pelados peladas rallado rallada rallados ralladas laminado laminada laminados laminadas fileteado fileteada fileteados fileteadas triturado triturada escurrido escurrida escurridos escurridas lavado lavada lavados lavadas limpio limpia limpios limpias deshuesado deshuesada machacado machacada majado majada batido batidos derretido derretida fundido fundida ablandada tamizado tamizada partido partida partidos ' +
      'grande grandes pequeño pequeña pequeños pequeñas mediano mediana medianos medianas maduro madura maduros maduras hermoso hermosa natural naturales casero casera tierno tierna fino fina finos finas gordo gorda entero enteros enteras buen buena buenos buenas calidad limpito opcional finamente muy bien aproximadamente ' +
      'duro dura duros duras lascas m xl en dados daditos rodajas tiras juliana trozos gajos aros láminas cuadraditos mitades cuartos sin con su hueso piel semillas espinas cáscara tripa temperatura ambiente tibio tibia caliente frío fría templado templada crudo cruda crudos crudas extra virgen suave tipo del de la el los las un una al a para gusto rojo roja').split(' ').filter((w) => w !== 'rojo' && w !== 'roja' && w !== 'entero'),
  ),
  cut: /\s(?:cortad[oa]s?(?:\s.*)?|sin (?:la )?(?:piel|hueso|semillas|cáscara|espinas)(?:\s.*)?|con (?:su )?(?:piel|hueso|cáscara)(?:\s.*)?)$/gi,
  counted: { pollo: 'Pollo entero' },
  /** What a word alone means in a Spanish kitchen, by the good's name. */
  same: {
    queso: 'Queso semicurado', 'queso curado': 'Queso manchego', carne: 'Ternera para guisar', 'carne picada': 'Carne picada mixta', ternera: 'Ternera para guisar', cerdo: 'Magro de cerdo', cordero: 'Cordero para guisar', pollo: 'Pechuga de pollo', pavo: 'Pechuga de pavo',
    pescado: 'Merluza', 'pescado blanco': 'Merluza', marisco: 'Preparado de marisco', pimiento: 'Pimiento rojo', chocolate: 'Chocolate negro', 'chocolate para postres': 'Chocolate negro', levadura: 'Levadura química', 'levadura de repostería': 'Levadura química', coco: 'Coco rallado', judías: 'Judías verdes', maíz: 'Maíz dulce', yema: 'Yemas de huevo', clara: 'Claras de huevo',
    'tomate natural': 'Tomate triturado', 'aceite de freír': 'Aceite de girasol', 'aceite suave': 'Aceite vegetal', fideos: 'Fideos', 'pan duro': 'Pan rústico, en rebanadas', 'pan del día anterior': 'Pan rústico, en rebanadas', 'vino de cocina': 'Vino blanco', 'leche templada': 'Leche entera', 'harina de trigo': 'Harina de trigo', 'harina de todo uso': 'Harina de trigo', 'harina común': 'Harina de trigo', 'queso de untar': 'Queso crema', 'nata líquida': 'Nata para cocinar', 'nata para postres': 'Nata para montar', 'nata para repostería': 'Nata para montar',
  },
  uncounted: /\b(?:colorante|tinta|huesos?|especias|hierbas aromaticas|hielo)\b/i,
  notFood: /\b(?:papel (?:de )?(?:horno|hornear|vegetal|aluminio|cocina|film)|film transparente|palillos?|brochetas? de (?:madera|bambu)|hilo (?:de cocina|bramante)|capsulas de papel|manga pastelera)\b/i,
  slip: /^(?:sal|pimienta)\b/i,
  headings: /^(?:para (?:la|el|los|las) .{2,40}|para (?:servir|decorar|acompañar)|(?:la |el )?(?:salsa|masa|relleno|cobertura|aliño|vinagreta|adobo|marinada|majado|sofrito|base|guarnición|glaseado|almíbar))$/i,
  serving: /^(?:para (?:servir|acompañar)|para la guarnición|guarnición|acompañamiento)$/i,
  ingredients: /^ingredientes(?: para .*)?$|^necesitarás$|^vas a necesitar$/i,
  page: {
    how: /^(?:preparación|elaboración|modo de preparación|cómo (?:hacer|preparar)|instrucciones|pasos)(?!\p{L}).{0,40}$/iu,
    ingredients: /^ingredientes|^(?:necesitarás|vas a necesitar)/i,
    serves: /(?:para|raciones|comensales|porciones|personas|salen)\D{0,4}(\d+)|(\d+)(?:[-–]\d+)? ?(?:raciones|personas|comensales|porciones|unidades)/i,
    servesLine: /^(?:para \d+|raciones|comensales|porciones)\b/i,
  },
}
