/** What the trials have cost, call by call, and a stop before the limit the user has said yes to. */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from '../lib/paths.ts'
import { AiError, type Purse } from '../../server/ai/client.ts'
import { readKey } from './nyckel.ts'

export const AI_DIR = join(ROOT, 'data', '.cache', 'ai')
const FILE = join(AI_DIR, 'kostnad.jsonl')
/** Dollars in all (2026-12-30, the user: at most 10 before asking again). */
export const LIMIT = 50

/** `only`: what the calls whose name begins so have cost. */
export const spent = (only = ''): number =>
  existsSync(FILE) ? readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as { what: string; dollars: number }).reduce((sum, l) => (l.what.startsWith(only) ? sum + l.dollars : sum), 0) : 0

export function purse(what: string, limit = LIMIT, only = ''): Purse {
  mkdirSync(AI_DIR, { recursive: true })
  let out = 0
  // The dearest a call can be, for those that have not come back yet.
  const most = (output: number) => (30_000 * output) / 1_000_000
  return {
    key: readKey(),
    before: (model) => {
      if (spent(only) + out + most(model.output) > limit) throw new AiError(`Taket på ${limit} dollar är nära: ${spent(only).toFixed(2)} använt.`)
      out += most(model.output)
      setTimeout(() => (out = Math.max(0, out - most(model.output))), 280_000).unref()
    },
    spent: (model, dollars) => appendFileSync(FILE, `${JSON.stringify({ at: new Date().toISOString(), what, model: model.id, dollars })}\n`),
  }
}
