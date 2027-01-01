import { useSyncExternalStore } from 'react'

/** Light or dark: the computer's setting until something else is chosen in the menu or the settings. */
export type Theme = 'light' | 'dark'
export type ThemeChoice = Theme | 'system'

/** Read by the inline script in index.html too, so keep the name in step. */
const KEY = 'receptbanken-tema'

const listeners = new Set<() => void>()
const computer = matchMedia('(prefers-color-scheme: dark)')

function themeChoice(): ThemeChoice {
  const set = document.documentElement.dataset.theme
  return set === 'light' || set === 'dark' ? set : 'system'
}

function currentTheme(): Theme {
  const choice = themeChoice()
  return choice === 'system' ? (computer.matches ? 'dark' : 'light') : choice
}

export function setTheme(choice: ThemeChoice): void {
  if (choice === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = choice
  try {
    if (choice === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, choice)
  } catch {
    // Private window or blocked storage: the choice still holds until the page is reloaded.
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  computer.addEventListener('change', listener)
  return () => {
    listeners.delete(listener)
    computer.removeEventListener('change', listener)
  }
}

/** What is shown, following the computer while nothing else is chosen. */
export const useTheme = (): Theme => useSyncExternalStore(subscribe, currentTheme)
export const useThemeChoice = (): ThemeChoice => useSyncExternalStore(subscribe, themeChoice)
