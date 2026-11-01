import { useEffect, useState } from 'react'

/**
 * Hash routing, hand-rolled.
 *
 * A handful of routes in a single-user local app do not justify a routing
 * dependency, and hash routing needs no server rewrites — which matters because
 * the files are served by a Vite middleware rather than a real web server.
 */

export type Route =
  | { name: 'list' }
  | { name: 'recipe'; id: string }
  | { name: 'ingredients' }
  | { name: 'sortiment' }
  | { name: 'calculator' }
  | { name: 'weight' }
  | { name: 'plan' }
  | { name: 'breakfast' }
  | { name: 'find' }
  | { name: 'archive' }

const RECIPE_PATH = /^#\/recept\/([a-z0-9]+(?:-[a-z0-9]+)*)$/

export const recipeHref = (id: string): string => `#/recept/${id}`

export const INGREDIENTS_HREF = '#/ingredienser'
export const SORTIMENT_HREF = '#/sortiment'
export const CALCULATOR_HREF = '#/kalkylator'
export const WEIGHT_HREF = '#/vikt'
export const PLAN_HREF = '#/veckan'
export const BREAKFAST_HREF = '#/frukost'
export const FIND_HREF = '#/hitta'
export const ARCHIVE_HREF = '#/arkiv'

export function parseRoute(hash: string): Route {
  if (hash === INGREDIENTS_HREF) return { name: 'ingredients' }
  if (hash === SORTIMENT_HREF) return { name: 'sortiment' }
  if (hash === CALCULATOR_HREF) return { name: 'calculator' }
  if (hash === WEIGHT_HREF) return { name: 'weight' }
  if (hash === PLAN_HREF) return { name: 'plan' }
  if (hash === BREAKFAST_HREF) return { name: 'breakfast' }
  if (hash === FIND_HREF) return { name: 'find' }
  if (hash === ARCHIVE_HREF) return { name: 'archive' }
  const match = RECIPE_PATH.exec(hash)
  return match ? { name: 'recipe', id: match[1]! } : { name: 'list' }
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash))

  useEffect(() => {
    const onChange = () => {
      setRoute(parseRoute(window.location.hash))
      // Landing halfway down a recipe because the list was scrolled is disorienting.
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  return route
}

export const goToList = (): void => {
  window.location.hash = ''
}
