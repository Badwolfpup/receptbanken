import { useEffect, useSyncExternalStore } from 'react'
import { deleteExtra, loadExtras, saveExtra } from './api.ts'
import { onOutside } from './outside.ts'
import type { ShoppingExtra } from './schema.ts'
import { addAmounts, sameExtra, type ExtraItem } from './sortiment.ts'

/**
 * The shopping list's extra varor in the program: one copy for Ingredienser,
 * Varor and Veckan, so adding in one shows in the others. The PC's file is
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

onOutside(() => loaded && void loadExtras().then(set, () => undefined))

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export function useExtras() {
  const current = useSyncExternalStore(subscribe, () => extras)
  useEffect(() => {
    loaded ??= loadExtras().then(set, () => {
      loaded = null
    })
  }, [])
  return {
    extras: current,
    /** One that stands there already keeps its row (the server sees to it), and this amount is added to its own. */
    add: async (item: ExtraItem, amount?: string) => {
      const there = extras.find((x) => sameExtra(x, item))
      const sum = amount ? addAmounts(there?.amount, amount) : there?.amount
      set(await saveExtra({ ...item, ...there, id: there?.id ?? newId(), ...(sum ? { amount: sum } : {}) }))
    },
    setAmount: async (extra: ShoppingExtra, amount: string) => {
      const { amount: _, ...rest } = extra
      set(await saveExtra(amount.trim() ? { ...rest, amount: amount.trim() } : rest))
    },
    remove: async (id: string) => set(await deleteExtra(id)),
    /** Re-read the file, for changes the phone made meanwhile. */
    reload: async () => set(await loadExtras()),
  }
}
