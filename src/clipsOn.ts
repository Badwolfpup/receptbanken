import { isSwedish } from './language.ts'

/**
 * Whether clips are shown and can be chosen: where the program is in Swedish (2027-01-01, the user), since that is what
 * the steps are read in and what the AI's clips have been tried in. The page is drawn anew when the language is changed.
 */
export const clipsOn: boolean = isSwedish()
