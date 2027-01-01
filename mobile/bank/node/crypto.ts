import { sha256 } from '../sha256.ts'

/** Only what the server's code asks for: createHash('sha256').update(text).digest('hex'). */
export function createHash(kind: string) {
  if (kind !== 'sha256') throw new Error(`Ingen ${kind} i telefonen`)
  let all = ''
  const hash = {
    update: (text: string) => ((all += text), hash),
    digest: () => sha256(all),
  }
  return hash
}
