/**
 * The pictures of goods: a photo of the kind (2026-12-30, the user: real pictures, none drawn), one for many varor (every
 * yoghurt), in the bank's data/images/varor/. A vara has one of its own when the user has chosen one for it ("Välj bild" under Varor).
 */

import { imageSrc } from './api.ts'
import { kindPhoto } from './bankFiles.ts'
import type { PantryIngredient } from './schema.ts'

export const kindPicture = (kind: string | undefined): string | null => {
  const photo = kindPhoto(kind)
  return photo && imageSrc(photo)
}

/** A saved ingredient's picture; one that is not saved goes by the kind it was said to be. */
export const goodsPicture = (entry: PantryIngredient | undefined, kind?: string): string | null =>
  entry?.image && entry.image.source !== 'willys' ? imageSrc(entry.image.file) : kindPicture(entry?.kind ?? kind)
