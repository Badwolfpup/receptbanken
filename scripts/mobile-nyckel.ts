/**
 * Makes the key the phone app is signed with, once: `npm run mobile:nyckel`. Android lets a new version in only when
 * it is signed with the same key, so one that is there is never written over. It lies outside the project, in
 * ~/.receptbanken-nyckel (or the folder RECEPTBANKEN_NYCKEL names), and should be copied somewhere safe.
 */
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const DIR = process.env.RECEPTBANKEN_NYCKEL ?? join(homedir(), '.receptbanken-nyckel')
const JAVA_HOME = process.env.JAVA_HOME ?? 'C:\\Program Files\\Android\\openjdk\\jdk-21.0.8'
const STORE = join(DIR, 'receptbanken.jks'), PROPERTIES = join(DIR, 'signing.properties')

if (existsSync(STORE) || existsSync(PROPERTIES)) throw new Error(`Det finns redan en nyckel i ${DIR}. Den ska användas: en app med en annan nyckel går inte att installera över den gamla.`)
const password = randomBytes(24).toString('hex')
mkdirSync(DIR, { recursive: true })
// The password goes in the environment, so that it is on no command line.
execFileSync(
  join(JAVA_HOME, 'bin', 'keytool.exe'),
  ['-genkeypair', '-keystore', STORE, '-alias', 'receptbanken', '-keyalg', 'RSA', '-keysize', '4096', '-validity', '20000', '-dname', 'CN=Receptbanken', '-storepass:env', 'NYCKELORD', '-keypass:env', 'NYCKELORD'],
  { env: { ...process.env, NYCKELORD: password }, stdio: ['ignore', 'ignore', 'inherit'] },
)
writeFileSync(PROPERTIES, `storeFile=receptbanken.jks\nstorePassword=${password}\nkeyAlias=receptbanken\nkeyPassword=${password}\n`)
console.log(`Nyckeln ligger i ${DIR}. Kopiera mappen till ett säkert ställe: utan den går appen inte att uppdatera.`)
