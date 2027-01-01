import type { CookKit } from './cooking.ts'
import { keepScreenOn } from './store.ts'
import { startTimer, tellTimer } from './timers.ts'

/** Laga-läget on the phone: Android rings, also with the app closed. */
export const phoneKit: CookKit = { keepScreenOn, startTimer, tellTimer, vibrates: true, wide: false }
