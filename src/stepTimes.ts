/** The times a step names, for its timers and for how long it takes (src/stepPlan.ts). */
import { pointDecimals } from './language.ts'

const NUMBER_WORDS: Record<string, number> = {
  en: 1, ett: 1, två: 2, tre: 3, fyra: 4, fem: 5, sex: 6, sju: 7, åtta: 8, nio: 9, tio: 10,
  femton: 15, tjugo: 20, trettio: 30, fyrtio: 40, femtio: 50,
  'half a': 0.5, 'half an': 0.5, another: 1, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  'eine halbe': 0.5, 'einer halben': 0.5, anderthalb: 1.5, eineinhalb: 1.5, zweieinhalb: 2.5, eine: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10,
  fünfzehn: 15, zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50,
  une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, huit: 8, neuf: 9, dix: 10, quinze: 15, vingt: 20, trente: 30, quarante: 40, cinquante: 50,
  un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50,
  due: 2, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, quindici: 15, venti: 20, trenta: 30, quaranta: 40, cinquanta: 50,
}
const PART: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75 }

const number = (s: string): number => {
  const part = PART[s.slice(-1)]
  return NUMBER_WORDS[s.toLowerCase()] ?? Number((part ? s.slice(0, -1) || '0' : s).replace(',', '.')) + (part ?? 0)
}

/** The longest first, or "eine halbe Stunde" would be read as one that has no unit. */
const NUMBERS = Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join('|')
/** By language: [the words of a unit, minutes in one, its short form, the same of just one]. Swedish and English have other short forms than the rest. */
const UNITS: readonly (readonly [words: string, minutes: number, short: string, one?: string])[] = [
  ['sekunder|sekund|sek', 1 / 60, 'sek'], ['minuter|minut|min', 1, 'min'], ['timmar|timme|tim', 60, 'tim', 'timme'],
  ['seconds?|secs?', 1 / 60, 'sec'], ['minutes?|mins?', 1, 'min'], ['hours?|hrs?', 60, 'hr'],
  ['Sekunden?', 1 / 60, 's'], ['Minuten?|Min\\.', 1, 'min'], ['Stunden?|Std\\.?', 60, 'h'],
  ['secondes?', 1 / 60, 's'], ['heures?|h', 60, 'h'],
  ['segundos?', 1 / 60, 's'], ['minutos?', 1, 'min'], ['horas?', 60, 'h'],
  ['second[oi]', 1 / 60, 's'], ['minut[oi]', 1, 'min'], ['or[ae]', 60, 'h'],
]
/** Only ever English; "minutes" is French too, and there the program's own language says how a decimal is written. */
const ENGLISH = /^(sec(ond)?s?|mins|hours?|hrs?)$/i
const writesPoint = (unit: string): boolean => ENGLISH.test(unit) || (/^minutes?$/i.test(unit) && pointDecimals())

const TIME = new RegExp(
  `(?<![\\p{L}\\d])(\\d*[¼½¾]|\\d+(?:[,.]\\d+)?|${NUMBERS})` +
    `(?:\\s*(?:[–-]|to|bis|à|a|ou|o|oder)\\s*(\\d*[¼½¾]|\\d+(?:[,.]\\d+)?))?\\s*(${UNITS.map(([words]) => words).sort((a, b) => b.length - a.length).join('|')})(?!\\p{L})(?:\\s?(\\d{2})(?!\\s*[\\d°%]|\\s*\\p{L}))?`,
  'giu',
)
const unitOf = (said: string) => UNITS.find(([words]) => new RegExp(`^(?:${words})$`, 'i').test(said))!
/** Half and quarter hours said in words, with the minutes. */
const SPOKEN: readonly (readonly [RegExp, number])[] = [
  [/(halvtimme|half (?:an )?hour|demi-heure|media hora|mezz['’ ]?ora)(?!\p{L})/iu, 30],
  [/(kvart(?!s)|quarter of an hour|viertelstunde|quart d['’]heure|cuarto de hora|quarto d['’]ora)(?!\p{L})/iu, 15],
  [/(dreiviertelstunde|trois quarts d['’]heure|tres cuartos de hora|tre quarti d['’]ora)(?!\p{L})/iu, 45],
]

export type StepTimer = { minutes: number; label: string }

/**
 * Every time a step names, once each: "3 minuter per sida" → 3 min, "25–30 minuter" →
 * 25 min (look then; the range is in the label), "en halvtimme", "1 timme". In the other languages
 * too: "1½ hours", "20 bis 25 Minuten", "1 h 30", "mezz'ora".
 */
export function stepTimers(text: string): StepTimer[] {
  const found: StepTimer[] = []
  for (const m of text.matchAll(TIME)) {
    const [, per, short, one] = unitOf(m[3]!)
    const low = number(m[1]!)
    const high = m[2] ? number(m[2]) : null
    if (!Number.isFinite(low) || low <= 0) continue
    if (m[4] && per === 60 && !high) {
      // "1 h 30"
      found.push({ minutes: low * 60 + Number(m[4]), label: `${low} h ${m[4]}` })
      continue
    }
    if (low < 1 && !high && per >= 1) {
      // "half a minute", "½ hour"
      const seconds = writesPoint(m[3]!) ? 'sec' : /^minut(er)?$/i.test(m[3]!) ? 'sek' : 's'
      found.push({ minutes: low * per, label: `${Math.round(low * 60)} ${per === 60 ? 'min' : seconds}` })
      continue
    }
    const shown = (n: number) => (writesPoint(m[3]!) ? String(n) : String(n).replace('.', ','))
    found.push({ minutes: low * per, label: `${shown(low)}${high ? `–${shown(high)}` : ''} ${low === 1 && !high ? (one ?? short) : short}` })
  }
  for (const [re, minutes] of SPOKEN) if (re.test(text) && !(minutes === 15 && found.some((t) => t.minutes === 45))) found.push({ minutes, label: `${minutes} min` })
  return found.filter((t, i) => found.findIndex((u) => u.minutes === t.minutes) === i)
}
