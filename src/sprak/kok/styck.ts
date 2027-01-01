/**
 * The cuts of meat of the languages other than Swedish: the same times in all of them, for ordinary sizes, and each
 * language's own words. Chicken with bone 82°, without 75°, pork 65°, steak 63°. The slow ones are estimates.
 */
import type { Language } from '../../language.ts'
import type { Cut } from '../../meat.ts'
import type { Span } from '../../kitchen.ts'

type Times = Pick<Cut, 'tab' | 'pace' | 'grad' | 'bone'> & { ugn?: Span; air?: readonly [degrees: number, from: number, to: number]; stek?: Span; sjud?: Span; hours?: Span; how: 'pieces' | 'strips' | 'dice' | null }
const slow = (tab: string, hours: Span, how: 'dice' | null): Times => ({ tab, pace: 'langkok', grad: 90, hours, how })
const TIMES = {
  thighBoneless: { tab: 'Kyckling', pace: 'snabbt', grad: 75, ugn: [20, 25], air: [190, 12, 16], stek: [5, 6], sjud: [10, 15], how: 'pieces' },
  thigh: { tab: 'Kyckling med ben', pace: 'snabbt', grad: 82, bone: true, ugn: [35, 40], air: [185, 22, 26], stek: [8, 10], sjud: [35, 40], how: null },
  breast: { tab: 'Kyckling', pace: 'snabbt', grad: 75, ugn: [20, 25], air: [180, 12, 15], stek: [4, 5], sjud: [8, 10], how: 'pieces' },
  drumstick: { tab: 'Kyckling med ben', pace: 'snabbt', grad: 82, bone: true, ugn: [35, 40], air: [185, 20, 25], stek: [8, 10], sjud: [35, 40], how: null },
  wing: { tab: 'Kyckling med ben', pace: 'snabbt', grad: 82, bone: true, ugn: [30, 35], air: [200, 15, 20], stek: [6, 8], sjud: [25, 30], how: null },
  leg: { tab: 'Kyckling med ben', pace: 'snabbt', grad: 82, bone: true, ugn: [40, 45], air: [190, 28, 32], stek: [8, 10], sjud: [40, 45], how: null },
  turkey: { tab: 'Kyckling', pace: 'snabbt', grad: 75, stek: [4, 5], sjud: [8, 10], how: 'pieces' },
  tenderloin: { tab: 'Fläsk', pace: 'snabbt', grad: 65, ugn: [20, 25], air: [180, 18, 22], stek: [3, 4], sjud: [5, 8], how: 'pieces' },
  chop: { tab: 'Fläsk', pace: 'snabbt', grad: 65, stek: [3, 4], sjud: [4, 5], how: 'strips' },
  steak: { tab: 'Nöt', pace: 'snabbt', grad: 63, stek: [2, 3], sjud: [2, 3], how: 'strips' },
  // Cut up when it is bought.
  beefStrips: { tab: 'Nöt', pace: 'snabbt', grad: 63, stek: [2, 3], sjud: [2, 3], how: null },
  dicedBeef: slow('Nöt', [1.5, 2], null),
  dicedPork: slow('Fläsk', [1, 1.5], null),
  dicedLamb: slow('Lamm', [1.5, 2], null),
  braising: slow('Nöt', [2, 2.5], 'dice'),
  brisket: slow('Nöt', [2.5, 3], 'dice'),
  porkShoulder: slow('Fläsk', [1, 1.5], 'dice'),
  lambShoulder: slow('Lamm', [1.5, 2], 'dice'),
} as const satisfies Record<string, Times>

export type CutId = keyof typeof TIMES
export type CutWords = {
  minutes: (time: Span) => string
  hours: (time: Span) => string
  /** "190°C for 12–16 minutes", from the degrees and the minutes already in words. */
  air: (degrees: number, minutes: string) => string
  pieces: (the: string) => string
  strips: (the: string) => string
  dice: (the: string) => string
}
/** The good it is called (src/sprak/varor/), what other names it fits, how it is said, and what refers to it when that is not the usual word. */
export type CutRow = readonly [id: CutId, example: string, re: RegExp, the: string, more?: { many?: true; it?: string }]

export const cutsIn = (language: Exclude<Language, 'sv'>, words: CutWords, rows: readonly CutRow[]): Cut[] =>
  rows.map(([id, example, re, the, more = {}]) => {
    const t: Times = TIMES[id]
    return {
      re, tab: t.tab, the, pace: t.pace, grad: t.grad, language, example, ...more,
      ...(t.bone ? { bone: true as const } : {}),
      ...(t.how ? { cut: words[t.how](the) } : {}),
      ...(t.ugn ? { ugn: words.minutes(t.ugn) } : {}),
      ...(t.air ? { air: words.air(t.air[0], words.minutes([t.air[1], t.air[2]])) } : {}),
      ...(t.stek ? { stek: words.minutes(t.stek) } : {}),
      ...(t.hours ? { sjud: words.hours(t.hours) } : t.sjud ? { sjud: words.minutes(t.sjud) } : {}),
    }
  })

export const span = ([from, to]: Span): string => (from === to ? half(from) : `${half(from)}–${half(to)}`)
/** 1.5 is 1½. */
const half = (n: number): string => (Number.isInteger(n) ? String(n) : `${Math.floor(n)}½`)
