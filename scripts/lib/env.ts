import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from './paths.ts'

let loaded = false

/** The ones pasted in Inställningar (server/ai/host.ts), which go before the file's. */
const pasted = new Map<string, string>()
export const giveKey = (name: string, value: string | null): void => void (value === null ? pasted.delete(name) : pasted.set(name, value))

/** Whether it is one that can be taken away in Inställningar, and not the file's. */
export const isPasted = (name: string): boolean => pasted.has(name)

function ensureLoaded(): void {
  if (loaded) return
  const envPath = join(ROOT, '.env')
  if (existsSync(envPath)) process.loadEnvFile(envPath)
  loaded = true
}

export function findKey(name: string): string | null {
  ensureLoaded()
  return pasted.get(name) ?? process.env[name] ?? null
}

export function requireEnv(name: string): string {
  const value = findKey(name)
  if (!value) {
    throw new Error(
      `${name} is not set. Copy .env.example to .env and fill in your API keys.`,
    )
  }
  return value
}
