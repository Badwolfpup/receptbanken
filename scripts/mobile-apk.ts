/**
 * Builds the phone app's APK. Run with `npm run mobile:apk`.
 *
 * The web part goes to dist-mobile and is copied into the Android project
 * (`npm run mobile:web`); Gradle then builds it with the JDK and SDK already on
 * this machine, and the APK is copied to mobile/apk/ with a version.json beside it.
 * The phone finds it there on Uppdatera (GET /api/mobil/app) and offers to install it.
 * Signed with the app's own key in ~/.receptbanken-nyckel (created once; back it up).
 *
 * RECEPTBANKEN_NYCKEL names another key folder and RECEPTBANKEN_APK_UT another output folder:
 * a build for others (the shared APK on GitHub Releases) is signed with a key of its own and must
 * never land in mobile/apk/, where this bank's own phone looks for updates. RECEPTBANKEN_INBYGGT
 * names a folder (paket.json and bilder/) to build into the app, so it works without a PC
 * (scripts/dela.ts). JAVA_HOME and AAPT2
 * override this machine's tool paths.
 */

import { execSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { APK_DIR } from './lib/paths.ts'

const JAVA_HOME = process.env.JAVA_HOME ?? 'C:\\Program Files\\Android\\openjdk\\jdk-21.0.8'
const AAPT2 = process.env.AAPT2 ?? 'C:\\Program Files (x86)\\Android\\android-sdk\\build-tools\\36.0.0\\aapt2.exe'
const ANDROID_DIR = join('mobile', 'android')
const BUILT = join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk')
const OUT_DIR = process.env.RECEPTBANKEN_APK_UT ?? APK_DIR
const OUT = join(OUT_DIR, 'Receptbanken.apk')

if (!existsSync(JAVA_HOME)) throw new Error(`Ingen JDK i ${JAVA_HOME}`)
const KEY_DIR = process.env.RECEPTBANKEN_NYCKEL ?? join(homedir(), '.receptbanken-nyckel')
const SIGNING = join(KEY_DIR, 'signing.properties')
if (!existsSync(SIGNING)) throw new Error(`Ingen signeringsnyckel i ${SIGNING} — återställ den från säkerhetskopian`)

const BUILT_IN = process.env.RECEPTBANKEN_INBYGGT
if (BUILT_IN && OUT_DIR === APK_DIR) throw new Error('En app med inbyggd data får inte läggas i mobile/apk/: sätt RECEPTBANKEN_APK_UT')
if (BUILT_IN) {
  execSync('npx vite build --config vite.mobile.config.ts', { stdio: 'inherit', env: { ...process.env, VITE_INBYGGT: '1' } })
  cpSync(BUILT_IN, join('dist-mobile', 'inbyggt'), { recursive: true })
  execSync('npx cap sync android', { stdio: 'inherit' })
} else execSync('npm run mobile:web', { stdio: 'inherit' })
execSync('.\\gradlew.bat assembleRelease --console=plain --quiet', {
  cwd: ANDROID_DIR,
  stdio: 'inherit',
  env: { ...process.env, JAVA_HOME, RECEPTBANKEN_NYCKEL: KEY_DIR },
})

// The version as Android sees it, read from the APK itself rather than recomputed.
const badging = execSync(`"${AAPT2}" dump badging "${BUILT}"`, { encoding: 'utf8' })
const versionCode = Number(/versionCode='(\d+)'/.exec(badging)?.[1])
if (!versionCode) throw new Error('Hittade ingen versionCode i APK:n')

// The APK lands whole before version.json names it, so the phone never fetches half a file.
mkdirSync(OUT_DIR, { recursive: true })
copyFileSync(BUILT, `${OUT}.tmp`)
renameSync(`${OUT}.tmp`, OUT)
const version = { versionCode, size: statSync(OUT).size, builtAt: new Date().toISOString() }
writeFileSync(join(OUT_DIR, 'version.json'), `${JSON.stringify(version, null, 2)}\n`)
console.log(`\nAPK: ${OUT} (version ${versionCode})`)
