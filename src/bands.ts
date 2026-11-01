/** The main-meal band from CLAUDE.md: lunch and middag are both 600–750 kcal per portion. */
export const MEAL_BAND = { min: 600, max: 750 } as const

export type BandVerdict = 'under' | 'in' | 'over'

export const bandVerdict = (kcal: number): BandVerdict =>
  kcal > MEAL_BAND.max ? 'over' : kcal < MEAL_BAND.min ? 'under' : 'in'

/** The bowl's colours: salvia inside the band, rosa over it, plain below it. */
export const BOWL_CLASS: Record<BandVerdict, string> = {
  in: 'bg-accent-soft text-teal',
  over: 'bg-over-soft text-over',
  under: 'bg-sunk text-ink-soft',
}

export function bandText(kcal: number): string {
  const v = bandVerdict(kcal)
  const band = `${MEAL_BAND.min}–${MEAL_BAND.max}`
  if (v === 'over') return `${Math.round(kcal - MEAL_BAND.max)} kcal över bandet ${band}`
  if (v === 'under') return `${Math.round(MEAL_BAND.min - kcal)} kcal under bandet ${band}`
  return `Inom bandet ${band}`
}
