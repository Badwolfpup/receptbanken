import { Capacitor, registerPlugin } from '@capacitor/core'
import { App as NativeApp } from '@capacitor/app'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { FileTransfer } from '@capacitor/file-transfer'
import type { Aisles, CatalogShelf, Goods, PantryIngredient, Plan, PlanEntry, Recipe } from '../src/schema.ts'
import type { Choice, PlanOp } from './plan.ts'
import { EMPTY_HOME, type Home } from './home.ts'
import type { Extra, ExtraOp, RecentExtra } from './extras.ts'
import type { Shop } from './stores.ts'
import type { Cooking } from './cooking.ts'

/**
 * The phone's copy of the recipe bank (docs/mobilapp-plan.html, steg 1).
 *
 * "Uppdatera" fetches GET /api/mobil/paket from the PC, then only the photos whose
 * version changed, into the app's own storage. The package file is written last
 * and by rename, so a fetch that fails halfway leaves the previous one in use.
 */

export type Package = {
  createdAt: string
  recipes: Recipe[]
  ingredients: PantryIngredient[]
  /** Lean: no ingredient lists or rejects; their packshots come along. */
  shelves: CatalogShelf[]
  /** Varor without a brand that matters (data/varor.json); absent from an older package. */
  goods?: Goods['goods']
  /** The shop order (data/gangar.json); null from a PC without one. */
  aisles: Aisles | null
  /** Citygross' order (data/gangar-citygross.json); absent from an older PC. */
  citygrossAisles?: Aisles | null
  /** Saved Willys ingredients the user's Willys does not sell; absent from an older PC. */
  notAtWillys?: string[]
  plan: Plan
  /** The shopping list's extra varor, shared with the web app; absent from an older PC. */
  extras?: Extra[]
  images: { file: string; version: string }[]
}

/**
 * `builtIn`: the shared app's own package (scripts/dela.ts, 2026-12-17), read from the APK. There is
 * no PC then: the week and the extra varor are kept on the phone alone.
 */
export type Stored = Package & { fetchedAt: string; builtIn?: true }

export type Progress = { done: number; total: number }

const DIR = Directory.Data
const PACKAGE = 'paket.json'
const PACKAGE_NEW = 'paket-ny.json'
/** file → version of every photo on the phone, saved as photos arrive. */
const VERSIONS = 'bilder.json'
const IMAGES = 'bilder'
/** Dishes for "Någon dag", phone only. */
const CHOICES = 'val.json'
/** The PC's plan as last heard from it, and the changes not yet sent. */
const PLAN_KNOWN = 'veckan.json'
const PLAN_QUEUE = 'veckan-ko.json'
/** "Någon dag" dishes left out of the shopping list, by shopKey; a day's tick is on its plan entry. */
const NOT_SHOPPING = 'handla-inte.json'
/** Lines in the basket while shopping, by line key. */
const BASKET = 'korg.json'
/** Aisles corrected in the shop: line key → aisle id. */
const OWN_AISLES = 'gangar-egna.json'
const OWN_AISLES_CITYGROSS = 'gangar-egna-citygross.json'
/** The store the shopping list is sorted for (mobile/stores.ts). */
const SHOP = 'butik.json'
/**
 * Extra varor: the PC's list as last heard from it and the changes not yet sent;
 * the phone-only list of the version before the PC kept them (moved over once);
 * and the ones added lately for the quick chips.
 */
const EXTRAS_KNOWN = 'extra-kanda.json'
const EXTRAS_QUEUE = 'extra-ko.json'
const EXTRAS_PHONE_ONLY = 'extra.json'
const RECENT_EXTRAS = 'extra-senaste.json'
/** What is at home: always, and this trip's exceptions. */
const HOME = 'hemma.json'
/** Laga-läget: the dish on the stove, its step and timers (mobile/cooking.ts). */
const COOKING = 'laga.json'
/** Photos fetched at once; the PC and the Wi-Fi both cope with more, this is plenty. */
const PARALLEL = 4

async function readJson<T>(path: string): Promise<T | null> {
  try {
    const { data } = await Filesystem.readFile({ path, directory: DIR, encoding: Encoding.UTF8 })
    return JSON.parse(data as string) as T
  } catch {
    return null
  }
}

const writeJson = (path: string, value: unknown) =>
  Filesystem.writeFile({ path, directory: DIR, encoding: Encoding.UTF8, data: JSON.stringify(value) })

export const loadChoices = async (): Promise<Choice[]> => (await readJson<Choice[]>(CHOICES)) ?? []

export const saveChoices = (choices: readonly Choice[]) => writeJson(CHOICES, choices)

export const loadKnownPlan = (): Promise<PlanEntry[] | null> => readJson<PlanEntry[]>(PLAN_KNOWN)

export const saveKnownPlan = (entries: readonly PlanEntry[]) => writeJson(PLAN_KNOWN, entries)

export const loadQueue = async (): Promise<PlanOp[]> => (await readJson<PlanOp[]>(PLAN_QUEUE)) ?? []

export const saveQueue = (queue: readonly PlanOp[]) => writeJson(PLAN_QUEUE, queue)

export const loadNotShopping = async (): Promise<string[]> => (await readJson<string[]>(NOT_SHOPPING)) ?? []

export const saveNotShopping = (keys: readonly string[]) => writeJson(NOT_SHOPPING, keys)

/**
 * Send queued plan changes in order, stopping at the first that does not get
 * through (not at home). Returns the ids sent — a change the PC refuses as
 * invalid counts as sent, or it would block the queue for good — and the PC's
 * plan after the last one, if any got through.
 */
export async function sendQueue(
  address: string,
  queue: readonly PlanOp[],
): Promise<{ sent: string[]; entries: PlanEntry[] | null }> {
  const base = `http://${address.trim()}`
  const sent: string[] = []
  let entries: PlanEntry[] | null = null
  for (const op of queue) {
    try {
      const response =
        op.kind === 'put'
          ? await fetch(`${base}/api/plan?meals=1`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(op.entry),
            })
          : await fetch(`${base}/api/plan/${op.date}${op.meal === 'lunch' ? '/lunch' : ''}?meals=1`, { method: 'DELETE' })
      if (response.ok) entries = ((await response.json()) as { plan: Plan }).plan.entries
      else if (response.status !== 400) break
      sent.push(op.id)
    } catch {
      break
    }
  }
  return { sent, entries }
}

export const loadBasket = async (): Promise<string[]> => (await readJson<string[]>(BASKET)) ?? []

export const saveBasket = (keys: readonly string[]) => writeJson(BASKET, keys)

export const loadOwnAisles = async (): Promise<Record<string, string>> =>
  (await readJson<Record<string, string>>(OWN_AISLES)) ?? {}

export const saveOwnAisles = (own: Readonly<Record<string, string>>) => writeJson(OWN_AISLES, own)

/** "Gång" corrections are per store: an item moved at Willys stays where it is at Citygross. */
export const loadOwnAislesCitygross = async (): Promise<Record<string, string>> =>
  (await readJson<Record<string, string>>(OWN_AISLES_CITYGROSS)) ?? {}

export const saveOwnAislesCitygross = (own: Readonly<Record<string, string>>) => writeJson(OWN_AISLES_CITYGROSS, own)

export const loadShop = async (): Promise<Shop> => ((await readJson<Shop>(SHOP)) === 'citygross' ? 'citygross' : 'willys')

export const saveShop = (shop: Shop) => writeJson(SHOP, shop)

export const loadKnownExtras = (): Promise<Extra[] | null> => readJson<Extra[]>(EXTRAS_KNOWN)

export const saveKnownExtras = (extras: readonly Extra[]) => writeJson(EXTRAS_KNOWN, extras)

export const loadExtraQueue = async (): Promise<ExtraOp[]> => (await readJson<ExtraOp[]>(EXTRAS_QUEUE)) ?? []

export const saveExtraQueue = (queue: readonly ExtraOp[]) => writeJson(EXTRAS_QUEUE, queue)

/**
 * The extra varor an older version kept on the phone alone, once, so they can be
 * queued for the PC; the file is removed so they are never queued twice.
 */
export async function takePhoneOnlyExtras(): Promise<Extra[]> {
  const old = (await readJson<Extra[]>(EXTRAS_PHONE_ONLY)) ?? []
  if (old.length > 0) await Filesystem.deleteFile({ path: EXTRAS_PHONE_ONLY, directory: DIR }).catch(() => undefined)
  return old
}

/** Send queued extra-vara changes, as `sendQueue` does for the plan. */
export async function sendExtraQueue(
  address: string,
  queue: readonly ExtraOp[],
): Promise<{ sent: string[]; items: Extra[] | null }> {
  const base = `http://${address.trim()}`
  const sent: string[] = []
  let items: Extra[] | null = null
  for (const op of queue) {
    try {
      const response =
        op.kind === 'put'
          ? await fetch(`${base}/api/inkopslista`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(op.item),
            })
          : await fetch(`${base}/api/inkopslista/${op.itemId}`, { method: 'DELETE' })
      if (response.ok) items = ((await response.json()) as { extras: Extra[] }).extras
      else if (response.status !== 400) break
      sent.push(op.id)
    } catch {
      break
    }
  }
  return { sent, items }
}

/** The dish being cooked in laga-läget, or null. */
export const loadCooking = (): Promise<Cooking | null> => readJson<Cooking>(COOKING)

export const saveCooking = (cooking: Cooking | null) =>
  cooking
    ? writeJson(COOKING, cooking)
    : Filesystem.deleteFile({ path: COOKING, directory: DIR }).catch(() => undefined)

export const loadRecentExtras = async (): Promise<RecentExtra[]> => (await readJson<RecentExtra[]>(RECENT_EXTRAS)) ?? []

export const saveRecentExtras = (recent: readonly RecentExtra[]) => writeJson(RECENT_EXTRAS, recent)

const Screen = registerPlugin<{ keepOn(options: { on: boolean }): Promise<void> }>('Screen')

/** Keep the screen from locking (while the shopping list is open), or let it again. */
export const keepScreenOn = (on: boolean) => Screen.keepOn({ on }).catch(() => undefined)

export const loadHome = async (): Promise<Home> => ({ ...EMPTY_HOME, ...(await readJson<Partial<Home>>(HOME)) })

export const saveHome = (home: Home) => writeJson(HOME, home)

/** What a PC has sent wins; without one, the package built into a shared app. */
export const loadStored = async (): Promise<Stored | null> =>
  (await readJson<Stored>(PACKAGE)) ?? (await readJson<Stored>(PACKAGE_NEW)) ?? (await loadBuiltIn())

/** The built-in package's folder in the app's own assets; its photos are shown straight from there. */
const BUILT_IN = 'inbyggt'
export const BUILT_IN_IMAGES = `${BUILT_IN}/bilder/`

/**
 * Never copied into storage, so a newer shared app brings its newer recipes by itself. Only a
 * shared build has one (VITE_INBYGGT, set by scripts/mobile-apk.ts).
 */
async function loadBuiltIn(): Promise<Stored | null> {
  if (!import.meta.env.VITE_INBYGGT) return null
  try {
    const response = await fetch(`${BUILT_IN}/paket.json`)
    const pkg = (await response.json()) as Package
    return { ...pkg, fetchedAt: pkg.createdAt, builtIn: true }
  } catch {
    return null
  }
}

/** Where the WebView loads a stored photo from: this plus the photo's file name. */
export async function imageBase(): Promise<string> {
  const { uri } = await Filesystem.getUri({ path: IMAGES, directory: DIR })
  return `${Capacitor.convertFileSrc(uri)}/`
}

export async function update(address: string, onProgress: (p: Progress) => void): Promise<Stored> {
  const base = `http://${address.trim()}`
  // ?meals=1: this app knows lunches; the PC keeps them from older versions.
  const response = await fetch(`${base}/api/mobil/paket?meals=1`)
  if (!response.ok) throw new Error(`Datorn svarade ${response.status}: ${await response.text()}`)
  const pkg = (await response.json()) as Package
  if (!Array.isArray(pkg.recipes) || !Array.isArray(pkg.images) || !Array.isArray(pkg.shelves)) {
    throw new Error('Paketet saknar recept, hyllor eller bilder')
  }

  const versions = (await readJson<Record<string, string>>(VERSIONS)) ?? {}
  const wanted = pkg.images.filter((image) => versions[image.file] !== image.version)
  const folders = new Set(pkg.images.map((image) => image.file.split('/').slice(0, -1).join('/')))
  for (const folder of folders) {
    await Filesystem.mkdir({ path: folder ? `${IMAGES}/${folder}` : IMAGES, directory: DIR, recursive: true }).catch(
      () => undefined, // already there
    )
  }

  const { uri: imagesUri } = await Filesystem.getUri({ path: IMAGES, directory: DIR })
  const failed: string[] = []
  let done = 0
  onProgress({ done, total: wanted.length })
  const queue = [...wanted]
  const worker = async () => {
    for (let image = queue.shift(); image; image = queue.shift()) {
      try {
        await FileTransfer.downloadFile({
          url: `${base}/api/images/${image.file}`,
          path: `${imagesUri}/${image.file}`,
        })
        versions[image.file] = image.version
      } catch {
        failed.push(image.file)
      }
      onProgress({ done: ++done, total: wanted.length })
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker))
  await writeJson(VERSIONS, versions)
  if (failed.length > 0) {
    throw new Error(`${failed.length} av ${wanted.length} bilder kom inte fram (${failed[0]}…). Det gamla paketet gäller.`)
  }

  const stored: Stored = { ...pkg, fetchedAt: new Date().toISOString() }
  // Whether rename replaces an existing file is up to the plugin, so the old one goes
  // first; loadStored falls back to the new file if the app dies between the two.
  await writeJson(PACKAGE_NEW, stored)
  await Filesystem.deleteFile({ path: PACKAGE, directory: DIR }).catch(() => undefined)
  await Filesystem.rename({ from: PACKAGE_NEW, to: PACKAGE, directory: DIR, toDirectory: DIR })

  // Photos nothing names any more, now that the new package is in place.
  const keep = new Set(pkg.images.map((image) => image.file))
  for (const file of Object.keys(versions)) {
    if (keep.has(file)) continue
    await Filesystem.deleteFile({ path: `${IMAGES}/${file}`, directory: DIR }).catch(() => undefined)
    delete versions[file]
  }
  await writeJson(VERSIONS, versions)
  return stored
}

// ---------------------------------------------------------------------------
// The app updating itself
// ---------------------------------------------------------------------------

/** What `npm run mobile:apk` writes beside the APK on the PC. */
export type AppVersion = { versionCode: number; size: number; builtAt: string }

const AppInstaller = registerPlugin<{ install(options: { path: string }): Promise<{ needsPermission: boolean }> }>(
  'AppInstaller',
)

/** This app's own versionCode, as Android has it installed; null in a browser, where the shared build is tried out. */
export const installedVersion = (): Promise<number | null> =>
  NativeApp.getInfo().then(
    (info) => Number(info.build),
    () => null,
  )

/** The newest APK on the PC, or null when none is built. */
export async function latestApp(address: string): Promise<AppVersion | null> {
  const response = await fetch(`http://${address.trim()}/api/mobil/app`)
  if (!response.ok) throw new Error(`Datorn svarade ${response.status}`)
  return ((await response.json()) as { app: AppVersion | null }).app
}

/**
 * Fetch the APK into the cache and hand it to Android's installer, which asks the
 * user to confirm. 'permission' means Android first wants Receptbanken allowed to
 * install apps: its settings page is open, and the user taps Installera again after.
 */
export async function installApp(address: string): Promise<'installer' | 'permission'> {
  const { uri } = await Filesystem.getUri({ path: 'Receptbanken.apk', directory: Directory.Cache })
  await FileTransfer.downloadFile({ url: `http://${address.trim()}/api/mobil/app.apk`, path: uri })
  const { needsPermission } = await AppInstaller.install({ path: uri })
  return needsPermission ? 'permission' : 'installer'
}
