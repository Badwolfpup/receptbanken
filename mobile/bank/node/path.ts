/** node:path for the bank's own paths: always with /, always from the top. */
export const sep = '/'
export function join(...parts: string[]): string {
  const out: string[] = []
  for (const part of parts.join('/').split('/')) {
    if (part === '..') out.pop()
    else if (part && part !== '.') out.push(part)
  }
  return `/${out.join('/')}`
}
export const dirname = (path: string) => path.slice(0, path.lastIndexOf('/')) || '/'
export const extname = (path: string) => /[^/](\.[^./]*)$/.exec(path)?.[1] ?? ''
export const relative = (from: string, to: string) => (to === from ? '' : to.slice(from.length + 1))
