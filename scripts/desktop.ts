/**
 * Builds the desktop program.
 *
 *   npm run desktop:prov   only the program, in dist-desktop/, for trying it on a copy (scripts/desktop-prov.ts)
 *   npm run desktop:test   a new test version for the user: raises the version, packs it with Velopack and
 *                          leaves it in testversion/, where the user's installed program finds it within a
 *                          minute, fetches it and shows "Starta om". The first time, and on a new computer,
 *                          the user runs testversion/ReceptbankenTest-win-Setup.exe once.
 *
 *   npm run desktop:publik  everyone else's, packed in publikversion/. It is put under Releases on GitHub only when the
 *                          user says "släpp". It begins with an empty bank in Documents, and looks for newer versions there.
 *
 *   npm run desktop:egen   for whoever has fetched the project and connected an AI of their own (AGENTS.md): the public
 *                          program with that AI in it, packed in egenversion/, where it also finds its newer versions.
 *
 * Test and public are built every time, so the trial can try both; several words pack several from one build.
 *
 * The test version works on this very folder's data/ and drafts/ (desktop/bank.ts). Its version is
 * package.json's, committed with the change it holds.
 */

import { execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { build, type BuildOptions } from 'esbuild'
import { packager } from '@electron/packager'
import { ROOT } from './lib/paths.ts'
import { MODEL } from '../src/aiModels.ts'

const OUT = join(ROOT, 'dist-desktop')
const APP = join(OUT, 'app')
const TEST_DIR = join(ROOT, 'testversion')

type Variant = { id: string; name: string; bank: string | null; updates: string; ai: boolean; languages: boolean; out: string }
const TEST: Variant = { id: 'ReceptbankenTest', name: 'Receptbanken test', bank: ROOT, updates: TEST_DIR, ai: true, languages: false, out: TEST_DIR }
const PUBLIC: Variant = {
  id: 'Receptbanken',
  name: 'Receptbanken',
  bank: null,
  updates: 'https://github.com/Badwolfpup/receptbanken/releases/latest/download',
  ai: false,
  languages: true,
  out: join(ROOT, 'publikversion'),
}

/** Takes the public one's place where it is installed, and keeps its bank. */
const OWN: Variant = { ...PUBLIC, updates: join(ROOT, 'egenversion'), ai: true, out: join(ROOT, 'egenversion') }

const PACKAGE = join(ROOT, 'package.json')
const own = JSON.parse(readFileSync(PACKAGE, 'utf8')) as { version: string }
const electronVersion = (JSON.parse(readFileSync(join(ROOT, 'node_modules/electron/package.json'), 'utf8')) as { version: string }).version

const release = process.argv.includes('test')
const publicRelease = process.argv.includes('publik')
const ownRelease = process.argv.includes('egen')
if (process.env.RECEPTBANKEN_ROT) throw new Error('RECEPTBANKEN_ROT är satt. Ta bort den först: programmet byggs av projektet, inte av banken.')
if (ownRelease && !MODEL) throw new Error('Ingen AI är vald. Fyll i src/aiModels.ts först, se AGENTS.md.')
const run = (command: string) => execSync(command, { cwd: ROOT, stdio: 'inherit' })

const [major, minor, patch] = own.version.split('.').map(Number)
/** Always newer than the last and than any public one, without a number to keep in git: days since 2026 and the minute. */
const ownVersion = () => {
  const minutes = Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 60_000)
  return `1.${Math.floor(minutes / 1440)}.${minutes % 1440}`
}
const version = ownRelease ? ownVersion() : release ? `${major}.${minor}.${patch! + 1}` : own.version

// Whoever chooses another language gets the whole program in it.
if (publicRelease || ownRelease) run('npx tsx scripts/sprak.ts allt')

rmSync(OUT, { recursive: true, force: true })
mkdirSync(APP, { recursive: true })

// The page, the program and the bridge between them.
run('npx vite build --outDir dist-desktop/app/web --emptyOutDir --logLevel warn')
const shared = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron', 'velopack'], logLevel: 'warning' } satisfies BuildOptions
await build({ ...shared, entryPoints: [join(ROOT, 'desktop/main.ts')], outfile: join(APP, 'main.cjs'), define: { 'import.meta.url': '""' } })
await build({ ...shared, entryPoints: [join(ROOT, 'desktop/preload.ts')], outfile: join(APP, 'preload.cjs') })
cpSync(join(ROOT, 'src/typsnitt/LICENSE.txt'), join(APP, 'Bricolage-Grotesque-LICENSE.txt'))

// Velopack is the one library that cannot be bundled: it has a Windows part of its own, found by its loader.
for (const library of ['velopack', '@neon-rs/load']) {
  cpSync(join(ROOT, 'node_modules', library), join(APP, 'node_modules', library), {
    recursive: true,
    filter: (path) => !path.endsWith('.node') || path.endsWith('win_x64_msvc.node'),
  })
}

/** Everyone else's program is read for the words that must never go out (data/publicera-sparr.txt), whole words only. */
function checkWords(app: string): void {
  const words = readFileSync(join(ROOT, 'data', 'publicera-sparr.txt'), 'utf8').split(/\r?\n/).map((w) => w.trim()).filter((w) => w && !w.startsWith('#'))
  const hits = readdirSync(app, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(json|js|cjs|html|css)$/.test(f) && !f.startsWith('node_modules')).flatMap((f) => {
    const text = readFileSync(join(app, f), 'utf8')
    return words.filter((w) => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(text)).map((w) => `${f}: "${w}"`)
  })
  if (hits.length > 0) throw new Error(`Den publika versionen har ord som inte får gå ut:\n  ${hits.join('\n  ')}`)
}

async function pack(variant: Variant, out = OUT): Promise<string> {
  const app = join(out, variant.id)
  cpSync(APP, app, { recursive: true })
  const { name, bank, updates, ai, languages } = variant
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: variant.id.toLowerCase(), productName: name, version, main: 'main.cjs' }))
  writeFileSync(join(app, 'kanal.json'), JSON.stringify({ name, bank, updates, ai, languages }))
  // Only the user has the list, and only what goes out from there needs it.
  if (variant === PUBLIC && (publicRelease || existsSync(join(ROOT, 'data', 'publicera-sparr.txt')))) checkWords(app)
  const [folder] = await packager({
    dir: app,
    out,
    name,
    executableName: 'Receptbanken',
    platform: 'win32',
    arch: 'x64',
    electronVersion,
    appVersion: version,
    icon: join(ROOT, 'desktop/ikon.ico'),
    win32metadata: { CompanyName: 'Receptbanken', FileDescription: name },
    asar: { unpack: '**/*.node' },
    prune: false,
    quiet: true,
  })
  // Chromium's own words in 50 languages; the program needs those it speaks, and the American to fall back on.
  for (const file of readdirSync(join(folder!, 'locales'))) {
    if (!['sv.pak', 'en-GB.pak', 'en-US.pak', 'de.pak', 'fr.pak', 'es.pak', 'it.pak'].includes(file)) rmSync(join(folder!, 'locales', file))
  }
  console.log(`Programmet: ${folder}`)
  return folder!
}

function installer({ id, name, out }: Variant, folder: string): void {
  mkdirSync(out, { recursive: true })
  run('dotnet tool restore')
  run(
    `dotnet vpk pack --packId ${id} --packVersion ${version} --runtime win-x64 --packDir "${folder}" --mainExe Receptbanken.exe ` +
      `--packTitle "${name}" --packAuthors Receptbanken --icon desktop/ikon.ico --outputDir "${out}" --shortcuts Desktop,StartMenuRoot`,
  )
}

if (ownRelease) {
  installer(OWN, await pack(OWN))
  prune(OWN.out)
  console.log(`\nVersion ${version} ligger i egenversion/`)
  process.exit(0)
}

const [testFolder, publicFolder] = await Promise.all([pack(TEST), pack(PUBLIC), ...(MODEL ? [pack(OWN, join(OUT, 'egen'))] : [])])

if (publicRelease) {
  // Made whole each time: what is really out there is on GitHub, not here.
  rmSync(PUBLIC.out, { recursive: true, force: true })
  installer(PUBLIC, publicFolder)
  console.log(`\nPublik version ${version} ligger i publikversion/ och är inte utlagd någonstans.`)
}

if (release) {
  installer(TEST, testFolder)
  // The version is only used up when there is a package with it.
  writeFileSync(PACKAGE, readFileSync(PACKAGE, 'utf8').replace(`"version": "${own.version}"`, `"version": "${version}"`))
  prune(TEST_DIR)
  console.log(`\nTestversion ${version} ligger i testversion/`)
}

/** Whole packages are large, and only the latest two are of use: the newest, and the one the next difference is made from. */
function prune(dir: string): void {
  const index = join(dir, 'releases.win.json')
  const feed = JSON.parse(readFileSync(index, 'utf8')) as { Assets: { FileName: string; Type: string; Version: string }[] }
  const versions = [...new Set(feed.Assets.map((a) => a.Version))].sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
  const keep = new Set(versions.slice(0, 2))
  for (const { FileName, Version } of feed.Assets) {
    if (!keep.has(Version) && existsSync(join(dir, FileName))) rmSync(join(dir, FileName))
  }
  writeFileSync(index, JSON.stringify({ Assets: feed.Assets.filter((a) => keep.has(a.Version)) }))
  for (const file of readdirSync(dir)) console.log(`  ${file}  ${(statSync(join(dir, file)).size / 1e6).toFixed(1)} MB`)
}
