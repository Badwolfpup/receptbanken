/**
 * The same server inside the phone app (2026-12-29): bundled into it with node's own parts swapped for the
 * phone's (vite.mobile.config.ts, mobile/bank/node/), and asked by a function call instead of over a network.
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleApiRequest, mobilePackage, readExtras, readPlan } from './api.ts'

export { mobilePackage, readExtras, readPlan }
export { setAiHost } from './ai/host.ts'

export type Asked = { method: string; url: string; type?: string; body?: Uint8Array }
export type Answered = { status: number; headers: Record<string, string>; body: string | Uint8Array }

export async function answer({ method, url, type, body }: Asked): Promise<Answered> {
  const said: Answered = { status: 200, headers: {}, body: '' }
  const req = {
    method,
    url,
    headers: type ? { 'content-type': type } : {},
    async *[Symbol.asyncIterator]() {
      if (body && body.length > 0) yield body
    },
  }
  const res = {
    get statusCode() {
      return said.status
    },
    set statusCode(status: number) {
      said.status = status
    },
    setHeader: (name: string, value: unknown) => void (said.headers[name] = String(value)),
    end: (content?: string | Uint8Array) => void (said.body = content ?? ''),
  }
  await handleApiRequest(req as unknown as IncomingMessage, res as unknown as ServerResponse)
  return said
}
