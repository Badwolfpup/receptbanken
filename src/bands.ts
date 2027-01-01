import { currentSettings } from './settings.ts'
import { say } from './language.ts'

/** What a portion of a main meal should land within: Mina mål in Inställningar, 600–750 kcal from the start. Null for no goal. */
export const mealBand = () => currentSettings().band

export type BandVerdict = 'under' | 'in' | 'over' | 'none'

export function bandVerdict(kcal: number): BandVerdict {
  const band = mealBand()
  return !band ? 'none' : kcal > band.max ? 'over' : kcal < band.min ? 'under' : 'in'
}

/** The bowl's colours: salvia inside the band, rosa over it, plain below it. */
export const BOWL_CLASS: Record<BandVerdict, string> = {
  in: 'bg-accent-soft text-teal',
  over: 'bg-over-soft text-over',
  under: 'bg-sunk text-ink-soft',
  none: 'bg-sunk text-ink',
}

/** Empty for someone with no goal. */
export function bandText(kcal: number): string {
  const v = bandVerdict(kcal)
  const goal = mealBand()
  if (!goal) return ''
  const { min, max } = goal
  const band = `${min}–${max}`
  if (v === 'over') return say('{0} kcal över målet {1}', Math.round(kcal - max), band)
  if (v === 'under') return say('{0} kcal under målet {1}', Math.round(min - kcal), band)
  return say('Inom målet {0}', band)
}
