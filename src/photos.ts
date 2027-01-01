/** A photo to choose for a recipe (2026-12-31, the user): from Pexels with a key, else from Wikimedia Commons, which needs none. */
import { z } from 'zod'

export const PHOTO_SOURCES = ['pexels', 'wikimedia'] as const
export type PhotoSource = (typeof PHOTO_SOURCES)[number]

export const FoundPhotoSchema = z.object({
  from: z.enum(PHOTO_SOURCES),
  thumb: z.string().max(5000),
  /** What is saved in the bank when it is chosen. */
  full: z.string().url().max(2000),
  alt: z.string().max(400),
  by: z.string().max(200),
  byUrl: z.string().url().nullable(),
  page: z.string().url().nullable(),
  /** Commons: "CC BY-SA 4.0", to be named with the photographer. */
  license: z.string().max(80).optional(),
})
export type FoundPhoto = z.infer<typeof FoundPhotoSchema>
/** `query`: what was searched for, to be changed by the user. `pexels`: whether there is a key. */
export type FoundPhotos = { query: string; from: PhotoSource; pexels: boolean; photos: FoundPhoto[] }
