/**
 * Which files are the bank's own: what the backup file holds (server/backup.ts) and what is synced with the
 * phone (src/bankSync.ts). A new file or folder in data/ that is the user's is added here, or it is lost when
 * they change computer and never reaches the phone. The phones' keys (telefoner.json) are left out on purpose.
 */

/** Folders that are the bank's: when a backup is read in, what is not in it goes. */
export const DIRS = ['drafts', 'data/recipes', 'data/egna-recept', 'data/oppnade', 'data/ingredients', 'data/katalog', 'data/marinader', 'data/saser']
export const FILES = [
  'profile', 'weight', 'plan', 'inkopslista', 'onskade-varor', 'receptko', 'sokningar', 'installningar',
  'frukost', 'varor', 'gangar', 'gangar-citygross', 'butik',
].map((name) => `data/${name}.json`)
export const PICTURES = ['data/images', 'data/images/ingredienser', 'data/images/varor', 'data/images/marinader', 'data/images/saser']

const SLUG = '[a-z0-9][a-z0-9-]*'
const TEXT = DIRS.map((dir) => new RegExp(`^${dir}/${SLUG}\\.json$`))
const PICTURE = PICTURES.map((dir) => new RegExp(`^${dir}/${SLUG}\\.(jpg|jpeg|png|webp|avif)$`, 'i'))
export const isText = (path: string): boolean => FILES.includes(path) || TEXT.some((t) => t.test(path))
export const isPicture = (path: string): boolean => PICTURE.some((p) => p.test(path))

/**
 * The photo of a kind of goods, `foto-<kategori>-<bild>`: many varor share one (every yoghurt), the text says which it is.
 * A kind that does not begin so is from when they were drawn, and has no picture.
 */
export const kindPhoto = (kind: string | undefined): string | null => (kind?.startsWith('foto-') ? `varor/${kind.slice(5)}.jpg` : null)

/** Every picture a file names: "file": "x.jpg", and the kind of a vara. */
export const picturesIn = (text: string): string[] => [
  ...new Set([
    ...[...text.matchAll(/"file":\s*"([^"]+\.(?:jpe?g|png|webp))"/gi)].map((m) => m[1]!),
    ...[...text.matchAll(/"kind":\s*"(foto-[a-z0-9-]+)"/g)].map((m) => kindPhoto(m[1])!),
  ]),
]
