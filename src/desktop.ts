/** What the desktop program offers the page (desktop/preload.ts). Absent in a browser. */
export type DesktopBridge = {
  /** Shown in the title bar: "Receptbanken test", or "Receptbanken" for everyone else's. */
  name: string
  version: string
  /** Built with an AI (src/aiOn.ts). */
  ai: boolean
  /** The language can be chosen: not in the user's own, which is Swedish. */
  languages: boolean
  /** Colours the window's own buttons to match the page. */
  setTheme: (dark: boolean) => void
  /** A newer version that is downloaded and only waits for a restart, now and as it changes. */
  onUpdate: (listener: (version: string) => void) => () => void
  restart: () => void
  /** The phone has changed the week or the shopping list. */
  onPhone: (listener: () => void) => () => void
}

export const desktop = (globalThis as { receptbanken?: DesktopBridge }).receptbanken
