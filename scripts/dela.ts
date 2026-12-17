/**
 * Share the bank with people who have no PC part: two files in a folder (a Google Drive folder,
 * say), overwritten in place so a link to them keeps working.
 *
 *   npm run dela                        # build both and put them in the folder
 *   npm run dela -- --prov              # build into dist-dela/ only
 *   npm run dela -- bilder              # fetch the free photos that are missing, and list them
 *   npm run dela -- bilder <id> <n> ["english query"]   # take the n:th hit instead (0 is the first)
 *
 * - Receptbanken.apk: the phone app with the recipes, ingredients, shelves and photos built in;
 *   it works without a PC. Signed with the sharing key, so it installs over the last shared one.
 * - Receptbanken-data.zip: data/ and drafts/ for a copy of the program from GitHub.
 *
 * Only what is listed in SHARED goes out: never the profile, weights, plan, shopping list or queue.
 * A photo the user put on a recipe themselves may be someone else's, so it is replaced by a free one
 * from Pexels (data/delade-bilder.json); the store logos are left out. Every text file is searched
 * for the words in data/publicera-sparr.txt, except those data/dela.json allows.
 *
 * data/dela.json: "mapp" (where the files go), "nyckel" (the sharing key's folder), "tillat" (words).
 */
import { execFileSync, execSync } from 'node:child_process'
import { closeSync, cpSync, existsSync, ftruncateSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { mobilePackage } from '../server/api.ts'
import type { RecipeImage } from '../src/schema.ts'
import { DATA_DIR, IMAGES_DIR, ROOT, STORE_LOGOS } from './lib/paths.ts'
import { fetchPhotoFor } from './lib/pexels.ts'

const SHARED = [
  'recipes', 'ingredients', 'katalog', 'marinader', 'saser',
  'frukost.json', 'varor.json', 'gangar.json', 'gangar-citygross.json', 'butik.json',
]
const OUT = join(ROOT, 'dist-dela')
const PHOTOS_PATH = join(DATA_DIR, 'delade-bilder.json')
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T
const writeJson = (path: string, value: unknown) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`)
}

const args = process.argv.slice(2)
const config = readJson<{ mapp: string; nyckel: string; tillat?: string[] }>(join(DATA_DIR, 'dela.json'))

// --- free photos in place of the user's own -------------------------------------

const photos: Record<string, RecipeImage> = existsSync(PHOTOS_PATH) ? readJson(PHOTOS_PATH) : {}

async function fetchShared(id: string, title: string, index = 0, ask?: string): Promise<void> {
  const draft = join(ROOT, 'drafts', `${id}.json`)
  const query = ask || (existsSync(draft) && readJson<{ photoQuery?: string }>(draft).photoQuery) || title
  const image = await fetchPhotoFor(query, id, title, index, { subdir: 'delade', size: 'large' })
  if (!image) return console.log(`  ${id}: ingen träff på "${query}", receptet delas utan bild`)
  photos[id] = image
  writeJson(PHOTOS_PATH, photos)
  console.log(`  ${id}: ${image.alt}`)
}

const own = readdirSync(join(DATA_DIR, 'recipes'))
  .map((f) => readJson<{ id: string; title: string; image?: RecipeImage | null }>(join(DATA_DIR, 'recipes', f)))
  .filter((r) => r.image?.source === 'user')

if (args[0] === 'bilder' && args[1]) {
  const recipe = own.find((r) => r.id === args[1])
  if (!recipe) throw new Error(`${args[1]} har ingen egen bild att byta ut`)
  await fetchShared(recipe.id, recipe.title, Number(args[2] ?? 0), args[3])
  process.exit(0)
}
for (const recipe of own) if (!photos[recipe.id]) await fetchShared(recipe.id, recipe.title)
if (args[0] === 'bilder') process.exit(0)

/** The entry as shared: its own photo swapped for the free one, or for none. */
function withSharedPhoto<T extends { id: string; image?: RecipeImage | null }>(entry: T): T {
  return entry.image?.source === 'user' ? { ...entry, image: photos[entry.id] ?? null } : entry
}

// --- what goes out ---------------------------------------------------------------

rmSync(OUT, { recursive: true, force: true })
const bank = join(OUT, 'data-paket')
for (const name of SHARED) {
  const from = join(DATA_DIR, name)
  if (existsSync(from)) cpSync(from, join(bank, 'data', name), { recursive: true })
}
cpSync(join(ROOT, 'drafts'), join(bank, 'drafts'), { recursive: true })
for (const dir of ['recipes', 'ingredients']) {
  for (const file of readdirSync(join(bank, 'data', dir))) {
    const path = join(bank, 'data', dir, file)
    const entry = readJson<{ id: string; image?: RecipeImage | null }>(path)
    if (entry.image?.source === 'user') writeJson(path, withSharedPhoto(entry))
  }
}

const whole = mobilePackage({ schemaVersion: 1, entries: [] }, [])
const app = {
  ...whole,
  recipes: whole.recipes.filter((r) => !r.meta.archived).map(withSharedPhoto),
  ingredients: whole.ingredients.map(withSharedPhoto),
}

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })

/** Every picture the files name: "image": "katalog/1.jpg" or "file": "x.jpg". */
function picturesIn(text: string): string[] {
  return [...text.matchAll(/"(?:file|image)":\s*"([^"]+\.(?:jpe?g|png|webp))"/gi)].map((m) => m[1]!)
}
function copyPictures(text: string, to: string): Set<string> {
  const files = new Set(picturesIn(text).filter((f) => !STORE_LOGOS.includes(f) && existsSync(join(IMAGES_DIR, f))))
  for (const file of files) cpSync(join(IMAGES_DIR, file), join(to, file))
  return files
}

const bankText = walk(join(bank, 'data')).map((f) => readFileSync(f, 'utf8')).join('\n')
const bankPictures = copyPictures(bankText, join(bank, 'data', 'images'))

const builtIn = join(OUT, 'inbyggt')
const { images: _, ...appData } = app
const appPictures = copyPictures(JSON.stringify(appData), join(builtIn, 'bilder'))
const versions = new Map(app.images.map((i) => [i.file, i.version]))
writeFileSync(
  join(builtIn, 'paket.json'),
  JSON.stringify({ ...appData, images: [...appPictures].sort().map((file) => ({ file, version: versions.get(file) ?? '1' })) }),
)

// --- the private word list ----------------------------------------------------------

const DENY_PATH = join(DATA_DIR, 'publicera-sparr.txt')
const allowed = new Set((config.tillat ?? []).map((w) => w.toLowerCase()))
const deny = !existsSync(DENY_PATH)
  ? []
  : readFileSync(DENY_PATH, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim().toLowerCase())
      .filter((l) => l && !l.startsWith('#') && !allowed.has(l))
// Whole words: the shelves hold hundreds of product names a short word can hide in.
const patterns = deny.map((w) => [w, new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu')] as const)
const hits = [...walk(bank), join(builtIn, 'paket.json')]
  .filter((f) => f.endsWith('.json'))
  .flatMap((f) => {
    const text = readFileSync(f, 'utf8')
    return patterns.filter(([, re]) => re.test(text)).map(([w]) => `${relative(OUT, f)}: "${w}"`)
  })
if (hits.length > 0) {
  console.error(`Stoppat — ${hits.length} träffar på spärrlistan:\n  ${hits.join('\n  ')}`)
  process.exit(1)
}
console.log(`${app.recipes.length} recept, ${app.ingredients.length} ingredienser, ${app.shelves.length} hyllor; ${appPictures.size} bilder i appen, ${bankPictures.size} i datapaketet`)

// --- the two files ------------------------------------------------------------------

const ZIP = join(OUT, 'Receptbanken-data.zip')
const APK = join(OUT, 'Receptbanken.apk')
writeFileSync(
  join(bank, 'LAS-MIG-datapaket.txt'),
  [
    'Receptbanken: recept, ingredienser, hyllor och bilder att börja med.',
    '',
    '1. Hämta programmet: https://github.com/Badwolfpup/receptbanken',
    '2. Packa upp den här filen i programmets mapp, så att "data" och "drafts" hamnar ovanpå de som finns där.',
    '   Gör det i en ny, tom receptbank: filer med samma namn skrivs över.',
    '3. Öppna mappen i din AI-assistent (Claude Code, Codex …) och skriv "Sätt upp receptbanken åt mig".',
    '',
    'Butiken, märkena och portionerna är den som delade paketets. Säg till assistenten vad du vill ändra.',
    '',
  ].join('\r\n'),
)
// Windows' own tar writes zip files; Git Bash's does not.
execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', ZIP, '-C', bank, '.'], { stdio: 'inherit' })

execSync('npx tsx scripts/mobile-apk.ts', {
  cwd: ROOT,
  stdio: 'inherit',
  env: { ...process.env, RECEPTBANKEN_NYCKEL: config.nyckel, RECEPTBANKEN_APK_UT: OUT, RECEPTBANKEN_INBYGGT: builtIn },
})

/** Written into the file that is there, never replaced by a new one: the shared link follows the file. */
function overwrite(from: string, to: string): void {
  const content = readFileSync(from)
  const fd = openSync(to, existsSync(to) ? 'r+' : 'w')
  try {
    for (let at = 0; at < content.length; ) at += writeSync(fd, content, at, content.length - at, at)
    ftruncateSync(fd, content.length)
  } finally {
    closeSync(fd)
  }
  if (!readFileSync(to).equals(content)) throw new Error(`${to} blev inte likadan som ${from}`)
}

const size = (path: string) => `${(statSync(path).size / 1e6).toFixed(0)} MB`
if (args.includes('--prov')) console.log(`\nProvbygge i ${OUT}: APK ${size(APK)}, datapaket ${size(ZIP)}`)
else {
  mkdirSync(config.mapp, { recursive: true })
  for (const file of [APK, ZIP]) {
    const to = join(config.mapp, relative(OUT, file))
    overwrite(file, to)
    console.log(`${to} (${size(to)})`)
  }
}
