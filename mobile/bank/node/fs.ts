/** What the server's code uses of node:fs, over the bank in memory (mobile/bank/files.ts). */
import { copyFile, exists, listDir, readFile, removeFile, rename, stat, writeFile } from '../files.ts'

export const existsSync = exists
export function readFileSync(path: string, encoding?: string): string | Uint8Array {
  const data = readFile(path)
  if (encoding) return typeof data === 'string' ? data : new TextDecoder().decode(data)
  return typeof data === 'string' ? Buffer.from(data) : Buffer.from(data as Uint8Array<ArrayBuffer>)
}
export const writeFileSync = (path: string, data: string | Uint8Array) => writeFile(path, data)
export const renameSync = rename
export const unlinkSync = removeFile
export const copyFileSync = copyFile
export const mkdirSync = () => undefined
export const statSync = stat
export function readdirSync(path: string, options?: { withFileTypes?: boolean }) {
  const inside = listDir(path)
  return options?.withFileTypes
    ? [...inside].map(([name, file]) => ({ name, isFile: () => file, isDirectory: () => !file }))
    : [...inside.keys()]
}
/** The copies in kopior/ are the computer's: a phone has the one bank and its backup file. */
export const cpSync = () => undefined
export const rmSync = () => undefined
