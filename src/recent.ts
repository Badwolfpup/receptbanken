/**
 * What was looked for and looked at last in "Hitta recept" (2026-12-29, the user: a recipe nearly added was
 * gone after a click elsewhere). The searches, the recipes opened but not added and what was changed on them
 * are the bank's, so they are the same in the phone and on the computer (src/foundList.ts, 2026-12-31).
 * Only a recipe being typed in and not yet saved is kept on this device.
 */
import type { Found } from './foundList.ts'
import { say } from './language.ts'

function read<T>(key: string, empty: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? empty
  } catch {
    return empty
  }
}
function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Full or switched off: nothing is remembered, and nothing else is lost.
  }
}

/** A recipe being typed in and not yet saved: their own, and one begun from the page at `address`. Neither takes the other's place. */
const draftKey = (address?: string): string => (address ? 'receptbanken-skrivs-av' : 'receptbanken-skrivs')
export function keptDraft<T extends { source: { url: string } | null }>(address?: string): T | null {
  const kept = read<T | null>(draftKey(address), null)
  return kept && kept.source?.url === address ? kept : null
}
export const keepDraft = (form: { source: { url: string } | null }): void => write(draftKey(form.source?.url), form)
export const forgetDraft = (address?: string): void => localStorage.removeItem(draftKey(address))

async function call<T = Found>(path = '', method = 'GET', body?: unknown): Promise<T> {
  // keepalive: a change made just before the window is closed gets there too.
  const response = await fetch(`/api/hittat${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }), ...(closing ? { keepalive: true } : {}) })
  const answer = (await response.json()) as T & { error?: string }
  if (!response.ok) throw new Error(answer.error ?? say('Fel {0}', response.status))
  return answer
}
const at = (slug: string) => `/oppnade/${encodeURIComponent(slug)}`

// --- until 2026-12-31 the browser kept them ----------------------------------------------

const OLD = ['receptbanken-sokningar', 'receptbanken-oppnade', 'receptbanken-paborjade-1'] as const
let moved: Promise<void> | null = null
/** Taken over by the bank once, and then gone from here. */
const moveOld = (): Promise<void> =>
  (moved ??= (async () => {
    if (OLD.every((key) => localStorage.getItem(key) === null)) return
    const [searches, opened, begun] = [read<string[]>(OLD[0], []), read<{ slug: string; title: string; source: string | null }[]>(OLD[1], []), read<Record<string, unknown>>(OLD[2], {})]
    await call('/flytta', 'POST', { searches, opened: opened.map((o) => ({ ...o, changes: begun[o.slug] ?? null })) })
    for (const key of OLD) localStorage.removeItem(key)
  })().catch(() => {
    moved = null
  }))

// --- what the user changes on a recipe, saved a moment after ------------------------------

const waiting = new Map<string, { state: unknown; timer: ReturnType<typeof setTimeout> }>()
let closing = false
let sent: Promise<unknown> = Promise.resolve()

function send(slug: string): void {
  const next = waiting.get(slug)
  if (!next) return
  clearTimeout(next.timer)
  waiting.delete(slug)
  // One after another: the last one said is the one that stands.
  const put = () => call(`${at(slug)}/andringar`, 'PUT', { state: next.state })
  sent = closing ? put().catch(() => undefined) : sent.then(put).catch(() => undefined)
}
/** Null: nothing is changed any more. */
export function keepChanges(slug: string, state: unknown): void {
  clearTimeout(waiting.get(slug)?.timer)
  waiting.set(slug, { state, timer: setTimeout(() => send(slug), 600) })
}
async function settle(): Promise<void> {
  for (const slug of [...waiting.keys()]) send(slug)
  await sent
}
window.addEventListener('pagehide', () => {
  closing = true
  for (const slug of [...waiting.keys()]) send(slug)
  closing = false
})

// -------------------------------------------------------------------------------------------

export async function loadFound(): Promise<Found> {
  await Promise.all([moveOld(), settle()])
  return call()
}
export const noteSearch = (q: string): Promise<Found> => call('/sokningar', 'POST', { q })
export const forgetSearch = (q: string): Promise<Found> => call(`/sokningar/${encodeURIComponent(q)}`, 'DELETE')
export const noteOpened = (slug: string): Promise<Found> => call(at(slug), 'POST')
export const forgetOpened = (slug: string): Promise<Found> => call(at(slug), 'DELETE')
/** What the user had changed on it, here or on another device, or null. */
export async function loadChanges<T>(slug: string): Promise<T | null> {
  await Promise.all([moveOld(), settle()])
  return (await call<{ state: T | null }>(`${at(slug)}/andringar`)).state
}
export async function forgetChanges(slug: string): Promise<void> {
  keepChanges(slug, null)
  await settle()
}
