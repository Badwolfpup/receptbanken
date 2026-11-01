/** Light or dark: the computer's setting until the switch in the nav is used, then the choice. */
export type Theme = 'light' | 'dark'

/** Read by the inline script in index.html too, so keep the name in step. */
const KEY = 'receptbanken-tema'

export function currentTheme(): Theme {
  const set = document.documentElement.dataset.theme
  if (set === 'light' || set === 'dark') return set
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // Private window or blocked storage: the switch still works until the page is reloaded.
  }
}
