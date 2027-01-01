import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { CookTimer, NativeTimer, TimerAction } from './cooking.ts'
import { say } from '../src/language.ts'

/**
 * Laga-läget's timers belong to Android (KitchenTimers.java): the countdown among the
 * notifications and on the lock screen, the ringing, and the buttons on both, which work with
 * the app closed. Here is only the page's way to them; what a button did comes back through
 * `onTimers` (`mergeTimers` in cooking.ts). In a browser there are none: nothing rings.
 */
const Timers = registerPlugin<{
  allow(): Promise<{ allowed: boolean }>
  list(): Promise<{ timers: NativeTimer[] }>
  start(options: { id: number; what: string; length: number; end: number; vibrate: boolean; words: Readonly<Record<string, string>> }): Promise<void>
  act(options: { id: number; action: TimerAction }): Promise<void>
  addListener(event: 'changed', listener: (state: { timers: NativeTimer[] }) => void): Promise<PluginListenerHandle>
}>('Timers')

/** What stands in the notifications and among Android's settings for them; there each is known by the Swedish text. */
const words = (): Readonly<Record<string, string>> => ({
  pausad: say('pausad'),
  'Fortsätt': say('Fortsätt'),
  Pausa: say('Pausa'),
  Avbryt: say('Avbryt'),
  'Timern är klar': say('Timern är klar'),
  'Stäng av': say('Stäng av'),
  'Starta om': say('Starta om'),
  'Timer som räknar ner': say('Timer som räknar ner'),
  'Visar en pågående timer bland aviseringarna och på låsskärmen': say('Visar en pågående timer bland aviseringarna och på låsskärmen'),
  'Timer som ringer och vibrerar': say('Timer som ringer och vibrerar'),
  'Timer som ringer': say('Timer som ringer'),
  'Larmljud när en timer i ett recept är klar': say('Larmljud när en timer i ett recept är klar'),
})

/** Hand it over to Android. `what` is the dish and the step. Returns what went wrong, in words, or null. */
export async function startTimer(timer: CookTimer, what: string, stillWanted: () => boolean): Promise<string | null> {
  try {
    if (!(await Timers.allow()).allowed) return say('Aviseringar är avstängda för Receptbanken, så timern ringer inte. Den räknar bara här på skärmen.')
    // Taken away while Android asked about notifications.
    if (!stillWanted()) return null
    await Timers.start({ id: timer.id, what, length: timer.length, end: timer.end, vibrate: timer.vibrate, words: words() })
    return null
  } catch (error) {
    return say('Timern kunde inte startas på telefonen, så den ringer inte ({0}).', error instanceof Error ? error.message : String(error))
  }
}

export const tellTimer = (id: number, action: TimerAction): void => void Timers.act({ id, action }).catch(() => undefined)

export const stopTimers = (timers: readonly CookTimer[]): void => timers.forEach((t) => tellTimer(t.id, 'stop'))

/** Called with Android's timers now, on every change and each time the app comes back. Returns a stop function. */
export function onTimers(listener: (timers: NativeTimer[]) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {}
  const handle = Timers.addListener('changed', (state) => listener(state.timers))
  void Timers.list().then((state) => listener(state.timers), () => undefined)
  return () => void handle.then((h) => h.remove())
}
