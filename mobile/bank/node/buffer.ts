/** As much of node's Buffer as the server's code uses, set before any of it is read. */

const latin1 = (bytes: Uint8Array): string => {
  let out = ''
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return out
}

class PhoneBuffer extends Uint8Array<ArrayBuffer> {
  static override from(data: unknown, encoding?: unknown): PhoneBuffer {
    if (typeof data === 'string') {
      const bytes = encoding === 'base64' ? Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) : new TextEncoder().encode(data)
      return new PhoneBuffer(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.length)
    }
    const bytes = new Uint8Array(data as ArrayLike<number>)
    return new PhoneBuffer(bytes.buffer, 0, bytes.length)
  }
  static concat(parts: readonly Uint8Array[]): PhoneBuffer {
    const whole = new PhoneBuffer(new ArrayBuffer(parts.reduce((sum, p) => sum + p.length, 0)))
    let at = 0
    for (const part of parts) {
      whole.set(part, at)
      at += part.length
    }
    return whole
  }
  override toString(encoding = 'utf8'): string {
    if (encoding === 'base64') return btoa(latin1(this))
    if (encoding === 'latin1') return latin1(this)
    return new TextDecoder().decode(this)
  }
}

;(globalThis as { Buffer?: unknown }).Buffer ??= PhoneBuffer
