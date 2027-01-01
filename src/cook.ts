/**
 * Laga-läget outside the phone (2026-12-30, the user: "öppna det ovanpå och så är det samma sak"): the same screens
 * as mobile/CookMode.tsx, in a window over the page (components/CookHost.tsx). One dish at a time; it goes on while
 * one looks at something else, and is still there if the program is closed in the middle of it.
 *
 * Here the page itself keeps the timers and rings. On the phone Android does, and "Laga receptet" goes to the phone's
 * own Laga-läget instead (`setCookOpener`).
 */
import { useSyncExternalStore } from 'react'
import { cookingOver, startCooking, timerLeft, type CookKit, type Cooking } from '../mobile/cooking.ts'
import { askConfirm } from './ask.ts'
import { say } from './language.ts'
import type { Method } from './method.ts'
import type { Recipe } from './schema.ts'

export type CookingNow = {
  /** As it was on the page when the cooking began, also what was not saved. */
  recipe: Recipe
  cooking: Cooking
  open: boolean
}

const KEY = 'receptbanken-laga'
let now: CookingNow | null = read()
const listeners = new Set<() => void>()

function read(): CookingNow | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as CookingNow | null
    return kept && !cookingOver(kept.cooking) ? { ...kept, open: false } : null
  } catch {
    return null
  }
}

function set(next: CookingNow | null): void {
  now = next
  if (next) localStorage.setItem(KEY, JSON.stringify(next))
  else localStorage.removeItem(KEY)
  listeners.forEach((l) => l())
}

export const useCookingNow = (): CookingNow | null =>
  useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, () => now)

export const changeCooking = (cooking: Cooking): void => { if (now) set({ ...now, cooking }) }
export const showCooking = (open: boolean): void => { if (now) set({ ...now, open }) }
export const endCooking = (): void => set(null)

/** The steps were changed while it is being cooked: the rest of it is cooked from the new ones. */
export function cookingChanged(recipe: Recipe): void {
  if (now?.recipe.id === recipe.id) set({ ...now, recipe })
}

type Opener = (recipe: Recipe, portions: number, method: Method) => void
let opener: Opener | null = null
export const setCookOpener = (open: Opener | null): void => void (opener = open)

/** "Laga receptet": `recipe` as it is on the page, with what it is eaten with in its rows. */
export async function openCooking(recipe: Recipe, portions: number, method: Method): Promise<void> {
  if (opener) return opener(recipe, portions, method)
  sound() // Allowed to sound from here on: this is a press of a button.
  if (now?.recipe.id === recipe.id && now.cooking.portions === portions && (now.cooking.method ?? 'ugn') === method) return set({ ...now, recipe, open: true })
  if (now && now.recipe.id !== recipe.id && !(await askConfirm(say('Börja med {0}?', recipe.title), say('Du lagar {0}. Den avslutas då.', now.recipe.title), say('Börja')))) return
  set({ recipe, cooking: startCooking(recipe, portions, undefined, method), open: true })
}

// --- the clock and the bell -------------------------------------------------------

let audio: AudioContext | null = null
function sound(): AudioContext | null {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    return audio
  } catch {
    return null
  }
}

/** Three short notes, as a kitchen timer has them. */
function ring(): void {
  const a = sound()
  if (!a) return
  for (const i of [0, 1, 2]) {
    const at = a.currentTime + i * 0.22, tone = a.createOscillator(), loud = a.createGain()
    tone.frequency.value = 1046
    loud.gain.setValueAtTime(0, at)
    loud.gain.linearRampToValueAtTime(0.35, at + 0.01)
    loud.gain.exponentialRampToValueAtTime(0.001, at + 0.18)
    tone.connect(loud).connect(a.destination)
    tone.start(at)
    tone.stop(at + 0.2)
  }
}

/** It rings until it is turned off, but nobody is home after five minutes. */
const RINGS = 5 * 60_000
export const ringing = (cooking: Cooking, at = Date.now()) => cooking.timers.filter((t) => timerLeft(t, at) <= 0)

/** Kept by the host while a dish is being cooked: rings, and ends the cooking when its time has passed. */
export function watchCooking(): () => void {
  const tick = setInterval(() => {
    if (!now) return
    if (cookingOver(now.cooking)) return endCooking()
    if (ringing(now.cooking).some((t) => timerLeft(t, Date.now()) > -RINGS)) ring()
  }, 1200)
  return () => clearInterval(tick)
}

/** The computer's screen kept on while the steps are shown; asked for again when the window comes back. */
let awake: WakeLockSentinel | null = null
let wanted = false
async function keepScreenOn(on: boolean): Promise<void> {
  wanted = on
  try {
    if (!on) await awake?.release()
    else if (document.visibilityState === 'visible') awake = await navigator.wakeLock.request('screen')
  } catch {
    // Not every browser has it, and then the screen does as it is used to.
  }
}
document.addEventListener('visibilitychange', () => { if (wanted) void keepScreenOn(true) })

export const pageKit: CookKit = {
  keepScreenOn,
  // The page has the timer already, in `cooking.timers`.
  startTimer: async () => {
    sound()
    return null
  },
  tellTimer: () => undefined,
  vibrates: false,
  wide: true,
}
