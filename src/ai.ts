/** The AI as the pages see it: whether there is one, what it is doing and what it costs (server/ai/). One copy for all of them. */
import { useEffect, useSyncExternalStore } from 'react'
import { working, type AiAsk, type AiChangeAsk, type AiJob, type AiPicture, type AiStatus, type OtherKey, type SaveAs } from './aiJobs.ts'
import { isSwedish, shownNumber, say } from './language.ts'
import { onPhone } from './onPhone.ts'
import { hearOutside } from './outside.ts'

/** Before anything has answered: what the pages say of an AI waits until it is known. */
export const NONE: AiStatus = { on: false, ready: false, ceiling: 0, spent: 0, calls: [], keys: { pexels: null, usda: null }, jobs: [] }
let status = NONE
let asked: Promise<void> | null = null
let next: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

async function call(path = '', method = 'GET', body?: unknown): Promise<void> {
  const response = await fetch(`/api/ai${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const answer = (await response.json()) as AiStatus & { error?: string }
  if (!response.ok) throw new Error(answer.error ?? say('Fel {0}', response.status))
  const saved = answer.jobs.filter((j) => j.recipeId && !status.jobs.some((was) => was.id === j.id && was.recipeId))
  status = answer
  listeners.forEach((l) => l())
  // The lists that are open show the new recipe at once.
  if (saved.length > 0) hearOutside(saved.map((j) => `data/recipes/${j.recipeId}.json`))
  follow()
}

/** While something is being made it is asked after every second, whatever page is open. */
function follow(): void {
  clearTimeout(next)
  if (status.jobs.some(working)) next = setTimeout(() => void call().catch(follow), 1000)
}

export const readAi = (): Promise<void> => (asked = call().catch(() => undefined))
export const startAi = (ask: AiAsk): Promise<void> => call('/recept', 'POST', ask)
export const startChange = (ask: AiChangeAsk): Promise<void> => call('/andra', 'POST', ask)
export const saveChange = (job: AiJob, as: SaveAs): Promise<void> => call(`/jobb/${job.id}/spara`, 'POST', { as })
export const forgetJob = (job: AiJob): Promise<void> => call(`/jobb/${job.id}`, 'DELETE')
export const saveKey = (key: string): Promise<void> => call('/nyckel', 'PUT', { key })
export const dropKey = (): Promise<void> => call('/nyckel', 'DELETE')
export const saveOtherKey = (name: OtherKey, key: string): Promise<void> => call(`/nyckel/${name}`, 'PUT', { key })
export const dropOtherKey = (name: OtherKey): Promise<void> => call(`/nyckel/${name}`, 'DELETE')
export const saveCeiling = (ceiling: number): Promise<void> => call('/tak', 'PUT', { ceiling })

export function useAi(): AiStatus {
  // The phone asks by itself, when its bank is open (mobile/App.tsx).
  useEffect(() => void (onPhone || (asked ?? readAi())), [])
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    () => status,
  )
}

/** Paid in dollars, thought of in kronor: near enough ten to one. The others see the dollars they pay in. */
export function money(dollars: number): string {
  if (!isSwedish()) return `$${shownNumber(dollars, dollars < 0.1 ? 3 : 2, true)}`
  const kronor = dollars * 10
  return kronor < 0.995 ? say('{0} öre', Math.round(kronor * 100)) : say('{0} kr', shownNumber(kronor, 2, true))
}

/** What the last one came to, said beside the button: nothing until there is one, since the price depends on the AI. */
export function useLastCost(): string {
  const last = useAi().calls.find((c) => c.what)
  return last ? say('Det senaste receptet kostade {0}.', money(last.dollars)) : ''
}

/** The long side a photo is sent with: enough for small print in a cookbook, and it costs only a few öre. */
const LONG_SIDE = 2000

export async function shrink(file: File): Promise<AiPicture> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error(say('Bilden {0} gick inte att läsa.', file.name))
  })
  const scale = Math.min(1, LONG_SIDE / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  const pen = canvas.getContext('2d')!
  // A picture without a ground of its own would be black in a JPEG.
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  return { type: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.85).split(',')[1]! }
}
