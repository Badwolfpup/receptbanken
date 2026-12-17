/**
 * A finished timer also beeps in the app, every other second until it is closed (or a
 * minute has passed), for when the phone is propped up on the bench with laga-läget open.
 * Made with Web Audio, so no sound file; it plays at the media volume.
 */

let context: AudioContext | null = null

/** Call from a tap (Starta timer): Android's WebView only starts audio after a gesture. */
export function unlockBeep(): void {
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume()
  } catch {
    // No audio: the notification still rings.
  }
}

/** Three short high beeps. */
export function beep(): void {
  if (!context) return
  try {
    if (context.state === 'suspended') void context.resume()
    const start = context.currentTime
    for (let i = 0; i < 3; i++) {
      const at = start + i * 0.28
      const tone = context.createOscillator()
      const gain = context.createGain()
      tone.type = 'square'
      tone.frequency.value = 1760
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(0.35, at + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18)
      tone.connect(gain).connect(context.destination)
      tone.start(at)
      tone.stop(at + 0.2)
    }
  } catch {
    // Ignore: the notification is the one that must work.
  }
}
