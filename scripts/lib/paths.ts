import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

/**
 * The folder that holds data/ and drafts/: the repo root, resolved from this file's location rather
 * than process.cwd(). The desktop program is one bundled file somewhere else, so it says where its
 * bank is instead (desktop/bank.ts, before anything here is loaded).
 */
export const ROOT = process.env.RECEPTBANKEN_ROT ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..')

export const DATA_DIR = join(ROOT, 'data')
export const RECIPES_DIR = join(DATA_DIR, 'recipes')
export const IMAGES_DIR = join(DATA_DIR, 'images')

export const recipePath = (id: string) => join(RECIPES_DIR, `${id}.json`)

export const PROFILE_PATH = join(DATA_DIR, 'profile.json')
export const WEIGHT_PATH = join(DATA_DIR, 'weight.json')
export const PLAN_PATH = join(DATA_DIR, 'plan.json')
/** The settings page's choices that are not one device's: how new recipes come in. */
export const SETTINGS_PATH = join(DATA_DIR, 'installningar.json')
/** The phones that may sync, with their keys: in .gitignore, and never in anything shared (server/phones.ts). */
export const PHONES_PATH = join(DATA_DIR, 'telefoner.json')
export const FRUKOST_PATH = join(DATA_DIR, 'frukost.json')
export const KATALOG_DIR = join(DATA_DIR, 'katalog')
export const RECEPTKO_PATH = join(DATA_DIR, 'receptko.json')
/** The phone app's latest APK and its version.json, served to the phone so it can update itself. */
export const APK_DIR = join(ROOT, 'mobile', 'apk')
/** The phone's shop order: aisles, a default per category, exceptions per ingredient. */
export const AISLES_PATH = join(DATA_DIR, 'gangar.json')
/** Citygross' walking order (2026-11-28); the phone switches between the two. */
export const CITYGROSS_AISLES_PATH = join(DATA_DIR, 'gangar-citygross.json')
/** The two stores' icons, under data/images/ (their trademarks: kept out of the public copy). */
export const STORE_LOGOS = ['butiker/willys.png', 'butiker/citygross.png']
/** Varor without a brand that matters (tandkräm). */
export const GOODS_PATH = join(DATA_DIR, 'varor.json')
/** Extra varor on the shopping list, shared by the program and the phone. */
export const EXTRAS_PATH = join(DATA_DIR, 'inkopslista.json')
/** Every extra vara ever typed in by hand: what the assortment lacks (src/wanted.ts). */
export const WANTED_PATH = join(DATA_DIR, 'onskade-varor.json')
/** What the user's own Willys does not sell, from scripts/butik.ts. */
export const STORE_PATH = join(DATA_DIR, 'butik.json')
