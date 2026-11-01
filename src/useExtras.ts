import { useEffect, useSyncExternalStore } from 'react'
import { deleteExtra, loadExtras, saveExtra } from './api.ts'
import type { ShoppingExtra } from './schema.ts'
import type { ExtraItem } from './sortiment.ts'

/**
 * The shopping list's extra varor in the web app: one copy for Ingredienser,
 * Sortiment and Veckan, so adding in one shows in the others. The PC's file is
 * the truth; the phone sends its own changes to it (data/inkopslista.json).
 */

let extras: ShoppingExtra[] = []
let loaded: Promise<void> | null = null
const listeners = new Set<() => void>()

const set = (next: ShoppingExtra[]) => {
  extras = next
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

/** Same thing, as far as the list goes: the saved ingredient, else the name. */
export const sameItem = (a: ExtraItem, b: ExtraItem): boolean =>
  (a.pantryId ?? a.name.toLowerCase()) === (b.pantryId ?? b.name.toLowerCase())

export function useExtras() {
  const current = useSyncExternalStore(subscribe, () => extras)
  useEffect(() => {
    loaded ??= loadExtras().then(set, () => {
      loaded = null
    })
  }, [])
  return {
    extras: current,
    add: async (item: ExtraItem, amount?: string) =>
      set(await saveExtra({ ...item, id: newId(), ...(amount ? { amount } : {}) })),
    setAmount: async (extra: ShoppingExtra, amount: string) => {
      const { amount: _, ...rest } = extra
      set(await saveExtra(amount.trim() ? { ...rest, amount: amount.trim() } : rest))
    },
    remove: async (id: string) => set(await deleteExtra(id)),
    /** Re-read the file, for changes the phone made meanwhile. */
    reload: async () => set(await loadExtras()),
  }
}
