import { useEffect, useState } from 'react'
import { scroller } from './scrollLock.ts'

/**
 * Hash routing, hand-rolled.
 *
 * A handful of routes in a single-user local app do not justify a routing
 * dependency, and hash routing needs no server rewrites — which matters because
 * the files are served by the program itself, not a web server.
 */

export type Route =
  | { name: 'list' }
  | { name: 'recipe'; id: string }
  | { name: 'goods'; category: string | null }
  | { name: 'calculator' }
  | { name: 'weight' }
  | { name: 'plan' }
  | { name: 'breakfast' }
  | { name: 'find' }
  | { name: 'import'; slug: string }
  /** Made by the AI: one found in Hitta recept, or what is pasted or photographed there. */
  | { name: 'ai'; slug: string | null }
  | { name: 'write'; slug: string | null }
  | { name: 'archive' }
  | { name: 'settings' }
  /** How an AI is connected. */
  | { name: 'connect' }

const RECIPE_PATH = /^#\/recept\/([a-z0-9]+(?:-[a-z0-9]+)*)$/

export const recipeHref = (id: string): string => `#/recept/${id}`

export const GOODS_HREF = '#/varor'
/** One category of the varor, by its name. */
export const goodsHref = (category: string): string => `${GOODS_HREF}/${encodeURIComponent(category)}`
export const CALCULATOR_HREF = '#/kalkylator'
export const WEIGHT_HREF = '#/vikt'
export const PLAN_HREF = '#/veckan'
export const BREAKFAST_HREF = '#/frukost'
export const FIND_HREF = '#/hitta'
export const importHref = (slug: string): string => `${FIND_HREF}/${encodeURIComponent(slug)}`
/** A recipe as text: a new one, or that of one begun. */
export const writeHref = (slug?: string): string => `${FIND_HREF}/skriv${slug ? `/${slug}` : ''}`
export const aiHref = (slug?: string): string => `${FIND_HREF}/ai${slug ? `/${encodeURIComponent(slug)}` : ''}`
export const ARCHIVE_HREF = '#/arkiv'
export const SETTINGS_HREF = '#/installningar'
export const CONNECT_HREF = '#/koppla-ai'

export function parseRoute(hash: string): Route {
  if (hash === GOODS_HREF) return { name: 'goods', category: null }
  if (hash.startsWith(`${GOODS_HREF}/`)) return { name: 'goods', category: decodeURIComponent(hash.slice(GOODS_HREF.length + 1)) }
  if (hash === CALCULATOR_HREF) return { name: 'calculator' }
  if (hash === WEIGHT_HREF) return { name: 'weight' }
  if (hash === PLAN_HREF) return { name: 'plan' }
  if (hash === BREAKFAST_HREF) return { name: 'breakfast' }
  if (hash === FIND_HREF) return { name: 'find' }
  if (hash === ARCHIVE_HREF) return { name: 'archive' }
  if (hash === SETTINGS_HREF) return { name: 'settings' }
  if (hash === CONNECT_HREF) return { name: 'connect' }
  if (hash === aiHref()) return { name: 'ai', slug: null }
  if (hash.startsWith(`${aiHref()}/`)) return { name: 'ai', slug: decodeURIComponent(hash.slice(aiHref().length + 1)) }
  if (hash === writeHref()) return { name: 'write', slug: null }
  if (hash.startsWith(`${writeHref()}/`)) return { name: 'write', slug: hash.slice(writeHref().length + 1) }
  if (hash.startsWith(`${FIND_HREF}/`)) return { name: 'import', slug: decodeURIComponent(hash.slice(FIND_HREF.length + 1)) }
  const match = RECIPE_PATH.exec(hash)
  return match ? { name: 'recipe', id: match[1]! } : { name: 'list' }
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash))

  useEffect(() => {
    const onChange = () => {
      setRoute(parseRoute(window.location.hash))
      // Landing halfway down a recipe because the list was scrolled is disorienting.
      scroller().scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  return route
}

export const goToList = (): void => {
  window.location.hash = ''
}
