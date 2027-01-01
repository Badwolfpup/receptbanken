import { registerPlugin } from '@capacitor/core'
import { App as NativeApp } from '@capacitor/app'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { FileTransfer } from '@capacitor/file-transfer'
import { inOrder } from './inOrder.ts'
import type { Choice } from './plan.ts'
import { EMPTY_HOME, type Home } from './home.ts'
import type { RecentExtra } from './extras.ts'
import type { Shop } from './stores.ts'
import type { Cooking } from './cooking.ts'
import type { Link } from './link.ts'

/**
 * What only this phone keeps, beside the bank (mobile/bank/files.ts): "Någon dag", what is at home, the basket,
 * the dish on the stove, the store and the link to the computer. And the app's way of updating itself.
 */

const DIR = Directory.Data
const CHOICES = 'val.json'
/** The PC's plan as last heard from it, and the changes not yet sent. */
/** "Någon dag" dishes left out of the shopping list, by shopKey; a day's tick is on its plan entry. */
const NOT_SHOPPING = 'handla-inte.json'
/** Lines in the basket while shopping, by line key. */
const BASKET = 'korg.json'
/** Aisles corrected in the shop: line key → aisle id. */
const OWN_AISLES = 'gangar-egna.json'
const OWN_AISLES_CITYGROSS = 'gangar-egna-citygross.json'
/** The store the shopping list is sorted for (mobile/stores.ts). */
const SHOP = 'butik.json'
const RECENT_EXTRAS = 'extra-senaste.json'
/** What is at home: always, and this trip's exceptions. */
const HOME = 'hemma.json'
/** Laga-läget: the dish on the stove, its step and timers (mobile/cooking.ts). */
const COOKING = 'laga.json'
/** The computer it syncs with, and the key to it. */
const LINK = 'koppling.json'
async function readJson<T>(path: string): Promise<T | null> {
  try {
    const { data } = await Filesystem.readFile({ path, directory: DIR, encoding: Encoding.UTF8 })
    return JSON.parse(data as string) as T
  } catch {
    return null
  }
}

const writeJson = inOrder((path: string, value: unknown) =>
  Filesystem.writeFile({ path, directory: DIR, encoding: Encoding.UTF8, data: JSON.stringify(value) }),
)

export const loadLink = (): Promise<Link | null> => readJson<Link>(LINK)

export const saveLink = (link: Link) => writeJson(LINK, link)

export const loadChoices = async (): Promise<Choice[]> => (await readJson<Choice[]>(CHOICES)) ?? []

export const saveChoices = (choices: readonly Choice[]) => writeJson(CHOICES, choices)

export const loadNotShopping = async (): Promise<string[]> => (await readJson<string[]>(NOT_SHOPPING)) ?? []

export const saveNotShopping = (keys: readonly string[]) => writeJson(NOT_SHOPPING, keys)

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
