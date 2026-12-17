import { LocalNotifications } from '@capacitor/local-notifications'

/**
 * A timer in laga-läget rings and vibrates when it is done, also with the app in the
 * background or the phone locked: Android's own notification at the end time, on a
 * channel of its own with high importance. Android asks once for notifications;
 * exact timing comes from USE_EXACT_ALARM in the manifest, granted without asking.
 */

/**
 * Made natively (MainActivity.createTimerChannel) with the alarm sound as an alarm, which the
 * plugin's createChannel cannot. The first version's channel, with the plain notification
 * sound, is removed.
 */
const CHANNEL = 'laga-larm'
const OLD_CHANNEL = 'laga-timer'
let ready: Promise<boolean> | null = null

/** Ask for notifications (once). False when the user said no. */
export function allowTimers(): Promise<boolean> {
  ready ??= (async () => {
    try {
      let { display } = await LocalNotifications.checkPermissions()
      if (display !== 'granted') display = (await LocalNotifications.requestPermissions()).display
      if (display !== 'granted') return false
      await LocalNotifications.deleteChannel({ id: OLD_CHANNEL }).catch(() => undefined)
      return true
    } catch {
      return false
    } finally {
      // A "no" may be changed in Android's settings; ask the system again next time.
      setTimeout(() => (ready = null), 0)
    }
  })()
  return ready
}

/** Ring at `end`. Returns false when notifications are not allowed (the timer still counts on screen). */
export async function ringAt(id: number, end: number, title: string, body: string): Promise<boolean> {
  if (!(await allowTimers())) return false
  try {
    await LocalNotifications.schedule({
      notifications: [{ id, title, body, channelId: CHANNEL, schedule: { at: new Date(end), allowWhileIdle: true } }],
    })
    return true
  } catch {
    return false
  }
}

export const cancelRing = (ids: readonly number[]) =>
  ids.length === 0
    ? Promise.resolve()
    : LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) }).catch(() => undefined)

/** A notification id: a 32-bit int, unique enough for a handful of timers. */
export const timerId = (): number => Math.floor(Date.now() / 1000) % 1_000_000_000 + Math.floor(Math.random() * 1000)
