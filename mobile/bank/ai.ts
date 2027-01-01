/** Where the AI's key and what it has cost lie in the phone: encrypted with a key that never leaves Android's Keystore (SecretPlugin.java). */
import { Capacitor, registerPlugin } from '@capacitor/core'
import { setAiHost } from 'virtual:bank'

const Secret = registerPlugin<{
  read(options: { name: string }): Promise<{ text?: string }>
  write(options: { name: string; text: string }): Promise<void>
  remove(options: { name: string }): Promise<void>
  unlock(options: { why: string }): Promise<{ open: boolean }>
}>('Secret')

/** Only in the user's own app: one for others has no AI built in (2026-12-30, the user). */
export function startAi(): void {
  if (import.meta.env.VITE_UTAN_AI === '1' || !Capacitor.isNativePlatform()) return
  setAiHost({
    read: async (name) => (await Secret.read({ name })).text ?? null,
    write: (name, text) => (text === null ? Secret.remove({ name }) : Secret.write({ name, text })),
    unlock: async (why) => (await Secret.unlock({ why })).open,
  })
}
