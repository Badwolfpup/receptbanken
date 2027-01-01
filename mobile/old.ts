/**
 * What an app from before the phone had the whole bank (2026-12-29) left behind: changes the computer never
 * got, and a shared app's own week and list. Taken over once, and then the old files go.
 */

import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import type { PlanEntry, ShoppingExtra } from '../src/schema.ts'

type Op = { kind: 'put'; entry?: PlanEntry; item?: ShoppingExtra } | { kind: 'delete'; date?: string; meal?: 'lunch'; itemId?: string }

const directory = Directory.Data
/** Null for one in pieces: that app wrote its files side by side (mobile/inOrder.ts). */
const read = async <T>(path: string): Promise<T[] | null> => {
  const data = await Filesystem.readFile({ path, directory, encoding: Encoding.UTF8 }).then((r) => r.data as string, () => '[]')
  try {
    return JSON.parse(data) as T[]
  } catch {
    return null
  }
}
const put = (path: string, body: unknown) => fetch(path, { method: 'PUT', body: JSON.stringify(body) })

/** Run once the bank is here. `linked`: the known lists came from the computer, so only what was waiting is news. */
export async function takeOver(linked: boolean): Promise<void> {
  if (localStorage.getItem('receptbanken.ny-bank')) return
  const queues = [await read<Op>('veckan-ko.json'), await read<Op>('extra-ko.json')]
  // One in pieces stopped here at every sync until 2026-12-30: what was waiting then is old by now, and would write over what has been done since.
  const queued = linked && queues.includes(null) ? [] : queues.flatMap((q) => q ?? [])
  if (!linked) {
    for (const entry of (await read<PlanEntry>('veckan.json')) ?? []) await put('/api/plan?meals=1', entry)
    for (const item of (await read<ShoppingExtra>('extra-kanda.json')) ?? []) await put('/api/inkopslista', item)
  }
  for (const op of queued) {
    if (op.kind === 'put') await (op.entry ? put('/api/plan?meals=1', op.entry) : put('/api/inkopslista', op.item))
    else await fetch(op.date ? `/api/plan/${op.date}${op.meal === 'lunch' ? '/lunch' : ''}` : `/api/inkopslista/${op.itemId}`, { method: 'DELETE' })
  }
  for (const path of ['veckan-ko.json', 'extra-ko.json', 'veckan.json', 'extra-kanda.json', 'extra.json', 'paket.json', 'paket-ny.json'])
    await Filesystem.deleteFile({ path, directory }).catch(() => undefined)
  localStorage.setItem('receptbanken.ny-bank', '1')
}
