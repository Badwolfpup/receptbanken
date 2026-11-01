import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from './paths.ts'

let loaded = false

function ensureLoaded(): void {
  if (loaded) return
  const envPath = join(ROOT, '.env')
  if (existsSync(envPath)) process.loadEnvFile(envPath)
  loaded = true
}

export function requireEnv(name: string): string {
  ensureLoaded()
  const value = process.env[name]
  if (!value) {
    throw new Error(
      `${name} is not set. Copy .env.example to .env and fill in your API keys.`,
    )
  }
  return value
}
