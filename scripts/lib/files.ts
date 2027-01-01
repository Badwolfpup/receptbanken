import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/** A file is whole or as it was, never half written; its folder is made when missing. */
export function writeAtomic(path: string, contents: string | Buffer): void {
  mkdirSync(dirname(path), { recursive: true })
  const temp = `${path}.tmp`
  writeFileSync(temp, contents)
  renameSync(temp, path)
}

export const writeJson = (path: string, value: unknown): void => writeAtomic(path, `${JSON.stringify(value, null, 2)}\n`)

/** Text without the line endings git may have given it on this computer. */
export const readText = (path: string): string => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
