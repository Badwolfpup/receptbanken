/**
 * Android writes files side by side: of three writes to the same file made at once, any of them may be the one that
 * stays. That lost changes made in one go, such as "Klar med handlingen" (2026-12-29, the user: goods ticked off came
 * back). So a file is written by one at a time, and what came meanwhile is written after it, only the last of it.
 */
export function inOrder<T>(write: (path: string, value: T) => Promise<unknown>): (path: string, value: T) => Promise<void> {
  const next = new Map<string, { value: T }>()
  const working = new Map<string, Promise<void>>()
  return (path, value) => {
    next.set(path, { value })
    const now = working.get(path)
    if (now) return now
    const run = (async () => {
      await null
      // Done in the same breath as nothing more is found: one that came in between would be written by nobody.
      try {
        for (let job = next.get(path); job; job = next.get(path)) {
          next.delete(path)
          await write(path, job.value)
        }
      } finally {
        working.delete(path)
      }
    })()
    working.set(path, run)
    return run
  }
}
