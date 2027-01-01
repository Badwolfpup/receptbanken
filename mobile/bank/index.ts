/**
 * The bank in the phone, opened once when the app starts. After that every page asks it as on the computer,
 * with fetch('/api/…'), and is answered by the server's own code here in the app (server/in-phone.ts).
 */

import './node/buffer.ts'
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { answer, mobilePackage, readExtras, readPlan } from 'virtual:bank'
import { setImageSource } from '../../src/api.ts'
import { setFileSaver } from '../../src/onPhone.ts'
import { hearOutside } from '../../src/outside.ts'
import { startAi } from './ai.ts'
import { fetchPictures, findPictures, forgetPictures, fromBase64, onBank, openFiles, pictureUrl, saveDocument, saved, tell } from './files.ts'

export { onBank, pictureUrl } from './files.ts'

async function local(url: string, init: RequestInit | undefined): Promise<Response> {
  const method = init?.method ?? 'GET'
  const headers = new Headers(init?.headers)
  const given = init?.body
  const body = given === undefined || given === null ? undefined : Buffer.from(await new Response(given).arrayBuffer())
  const type = headers.get('content-type') ?? (given instanceof Blob ? given.type : undefined)
  const backup = url === '/api/kopia' && method === 'GET'
  if (backup) await fetchPictures()
  const said = await answer({ method, url, ...(type ? { type } : {}), ...(body ? { body } : {}) })
  if (backup) forgetPictures()
  tell('here')
  // What it says is saved is saved.
  await saved()
  return new Response(said.body as BodyInit, { status: said.status, headers: said.headers })
}

/** Out on the net through Android, which is not stopped at another site's door as a page is. */
async function outside(url: string, init: RequestInit | undefined): Promise<Response> {
  const headers = Object.fromEntries(new Headers(init?.headers))
  const data = typeof init?.body === 'string' ? init.body : undefined
  const asked = CapacitorHttp.request({
    url,
    method: init?.method ?? 'GET',
    headers,
    ...(data === undefined ? {} : { data }),
    responseType: 'arraybuffer',
    disableRedirects: init?.redirect === 'manual',
    connectTimeout: 15_000,
    // Only the AI is sent anything, and it thinks for minutes at a time.
    readTimeout: data === undefined ? 20_000 : 290_000,
  })
  const stopped = new Promise<never>((_, no) => init?.signal?.addEventListener('abort', () => no(init.signal!.reason)))
  const { status, data: answered, headers: got } = await Promise.race([asked, stopped])
  const kept = Object.entries(got).filter(([name]) => !/^(content-encoding|content-length|transfer-encoding|x-android-.*)$/i.test(name) && name !== 'null')
  const replied = new Headers(kept)
  // Android's answer is base64, except for json, which it has read already, and the text of an error.
  const plain = status >= 400 || /json/i.test(replied.get('content-type') ?? '')
  const bytes = typeof answered !== 'string' ? new TextEncoder().encode(JSON.stringify(answered)) : plain ? new TextEncoder().encode(answered) : fromBase64(answered)
  return new Response(status === 204 || status === 304 ? null : bytes, { status, headers: replied })
}

export async function openBank(): Promise<void> {
  await Promise.all([openFiles(), findPictures()])
  setImageSource(pictureUrl)
  setFileSaver(saveDocument)
  startAi()
  const net = window.fetch.bind(window)
  window.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    if (url.startsWith('/api/')) return local(url, init)
    if (/^https?:/.test(url) && !url.startsWith(location.origin) && Capacitor.isNativePlatform()) return outside(url, init)
    return net(input, init)
  }
  // Several pages are open at once here (the tabs), so each hears of what another has changed too.
  onBank(({ paths }) => hearOutside(paths))
}


export type Package = ReturnType<typeof mobilePackage>
export const readPackage = (): Package => mobilePackage(readPlan(), readExtras())
/** The two that change all the time, without reading the rest again. */
export const readLists = (): Pick<Package, 'plan' | 'extras'> => ({ plan: readPlan(), extras: readExtras() })
