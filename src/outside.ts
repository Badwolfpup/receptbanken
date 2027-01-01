import { desktop } from './desktop.ts'

/**
 * The bank was changed by someone else than this page: the phone, heard by the program, or the computer, heard
 * by the phone app. Every page that keeps a copy of something reads it again. `paths`: which files, where known.
 */
type Listener = (paths?: readonly string[]) => void
const listeners = new Set<Listener>()
export const hearOutside: Listener = (paths) => listeners.forEach((listener) => listener(paths))
desktop?.onPhone(() => hearOutside())

export function onOutside(listener: Listener): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
