/**
 * Questions the app asks, in its own dialog (components/AskHost.tsx): the desktop program
 * has no window.prompt at all, and window.confirm there can leave the text fields dead.
 * `await ask(…)` from anywhere; one question at a time.
 */
import { say } from './language.ts'

export type Question =
  | { kind: 'confirm'; title: string; text: string; yes: string }
  | { kind: 'number'; title: string; text: string; unit: string; max: number; label: string; start?: number; whole?: boolean }

export type Asked = { question: Question; answer: (value: number | null) => void }

let show: ((asked: Asked | null) => void) | null = null

/** The host tells where questions are shown; the returned function takes it back. */
export function hostQuestions(listener: (asked: Asked | null) => void): () => void {
  show = listener
  return () => {
    if (show === listener) show = null
  }
}

function put(question: Question): Promise<number | null> {
  return new Promise((resolve) => {
    if (!show) return resolve(null)
    show({
      question,
      answer: (value) => {
        show?.(null)
        resolve(value)
      },
    })
  })
}

export const askConfirm = async (title: string, text: string, yes: string): Promise<boolean> =>
  (await put({ kind: 'confirm', title, text, yes })) !== null

/** The weight of one piece of a product whose pack does not say; null when the user cancels. */
export const askPieceGrams = (name: string): Promise<number | null> =>
  put({
    kind: 'number',
    title: say('Vad väger en bit?'),
    text: say('En skiva eller bit av {0}. Förpackningen säger det ofta som "ca 20 skivor": dela då vikten med antalet.', name),
    unit: 'g',
    max: 2000,
    label: say('Vikt i gram'),
  })

/** A whole number from 1, beginning at what it is now; null when the user cancels. */
export const askCount = (title: string, text: string, unit: string, start: number, most: number): Promise<number | null> =>
  put({ kind: 'number', title, text, unit, max: most + 1, label: title, start, whole: true })
