/** What scrolls: the content beside the menu in the desktop program, the page itself in a browser. */
export const scroller = (): HTMLElement => document.querySelector<HTMLElement>('[data-scroller]') ?? document.documentElement

/**
 * The page's scroll lock while an overlay is open. A count, not a saved value: Veckan's
 * picker with a recipe preview over it unmount together when "Öppna receptet" leaves the
 * view, the picker first — so each restoring what it saw on opening left the page locked,
 * unscrollable, its menu out of reach (2026-11-01). An attribute, not a style on the scroller:
 * the view that opened the overlay may be gone, its scroller with it, when the lock is released.
 */
let locks = 0

/** Lock the page; the returned function releases this lock (once), unlocking with the last. */
export function lockScroll(): () => void {
  if (locks++ === 0) document.documentElement.dataset.locked = ''
  let released = false
  return () => {
    if (released) return
    released = true
    if (--locks === 0) delete document.documentElement.dataset.locked
  }
}
