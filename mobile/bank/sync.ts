/**
 * The phone's bank and the computer's made alike (2026-12-29). Everything goes both ways: what only one side
 * has changed is taken by the other, lists are put together entry by entry, and of a recipe changed on both
 * sides the latest wins (src/bankSync.ts). The computer copies what it is about to lose.
 */

import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { FileTransfer } from '@capacitor/file-transfer'
import { isText, picturesIn } from '../../src/bankFiles.ts'
import { compare, isList, mergeList, SYNC_FORMAT, type BankState, type FileChange, type Mark } from '../../src/bankSync.ts'
import { inOrder } from '../inOrder.ts'
import { ask, clockAhead, pictures as pictureAddress } from '../link.ts'
import { dropOld, hashOf, PICTURE_DIR, pictureBytes, pictureCame, pictures, removeFile, ROOT, saved, tell, textOf, textPaths, writeFile } from './files.ts'
import { say } from '../../src/language.ts'

const KEPT = 'synk.json'
/** What the two had when they were last alike, and the lists' texts, to merge from. */
type Last = { files: Record<string, string>; lists: Record<string, string>; mark?: string }
let last: Last | null = null

const stored = { path: KEPT, directory: Directory.Data, encoding: Encoding.UTF8 } as const
async function readLast(): Promise<Last> {
  // Missing or in pieces: as with a computer it has not met, everything is compared anew.
  last ??= await Filesystem.readFile(stored)
    .then(({ data }) => JSON.parse(data as string) as Last)
    .catch(() => ({ files: {}, lists: {} }))
  return last
}
const write = inOrder((_: string, data: string) => Filesystem.writeFile({ ...stored, data }))
const keepLast = () => write(KEPT, JSON.stringify(last))
/** For another computer: nothing is known to be alike with that one. */
export async function forgetLast(): Promise<void> {
  last = { files: {}, lists: {} }
  await keepLast()
}

export type Progress = { done: number; total: number }

async function askFor<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const { status, data } = await ask(method, path, body)
  if (status === 404) throw new Error(say('Programmet på datorn är äldre än appen. Starta om det, så uppdateras det.'))
  if (status !== 200) throw new Error((data as { error?: string }).error ?? say('Datorn svarade {0}', status))
  return data as T
}

function mine(): Record<string, Mark> {
  const all: Record<string, Mark> = {}
  for (const path of textPaths()) if (isText(path)) all[path] = hashOf(path)!
  return all
}

/** Changes here that the computer has not got. */
export async function waiting(): Promise<boolean> {
  const { files } = await readLast()
  const here = mine()
  return (
    Object.entries(here).some(([path, m]) => files[path] !== m.hash) ||
    Object.keys(files).some((path) => !(path in here)) ||
    namedPictures().some((file) => pictures.get(file)?.startsWith('egen-'))
  )
}

const put = (path: string, text: string | null, time: number): void => {
  if (text !== null) writeFile(`${ROOT}/${path}`, text, time)
  else if (textOf(path) !== null) removeFile(`${ROOT}/${path}`)
}

/** Sent in pieces of about this many letters. */
const PIECE = 1_500_000

/** One time through. True when something was changed on either side meanwhile, so it has to be done again. */
async function filesOnce(state: BankState): Promise<boolean> {
  const here = mine()
  const hasRecipes = (files: object) => Object.keys(files).some((path) => path.startsWith('data/recipes/'))
  // A bank that is suddenly empty has lost its files, not had every recipe taken away: it is filled from the other.
  if (hasRecipes((await readLast()).files) && !(hasRecipes(here) && hasRecipes(state.files))) await forgetLast()
  const known = await readLast()
  const { send, fetch, both, same } = compare(here, state.files, known.files)
  const wanted = [...fetch, ...both].filter((path) => state.files[path])
  const texts: Record<string, string> = {}
  for (let i = 0; i < wanted.length; i += 300) Object.assign(texts, (await askFor<{ texts: Record<string, string> }>('POST', '/api/bank/hamta', { paths: wanted.slice(i, i + 300) })).texts)

  const agree = (path: string) => {
    const mark = hashOf(path)
    if (mark) known.files[path] = mark.hash
    else delete known.files[path]
    if (!isList(path)) return
    const text = textOf(path)
    if (text === null) delete known.lists[path]
    else known.lists[path] = text
  }
  same.forEach(agree)

  let again = false
  const changes: FileChange[] = send.map((path) => ({ path, text: textOf(path), was: state.files[path]?.hash ?? null }))
  for (const path of [...fetch, ...both]) {
    const theirs = state.files[path]
    // Written here while the answer was on its way, or gone from there: next time round.
    if ((hashOf(path)?.hash ?? null) !== (here[path]?.hash ?? null) || (theirs && texts[path] === undefined)) {
      again = true
      continue
    }
    if (!both.includes(path)) {
      put(path, theirs ? texts[path]! : null, theirs?.time ?? 0)
      agree(path)
      continue
    }
    const ours = here[path]
    const oursIsLater = !theirs || (ours !== undefined && ours.time + clockAhead() > theirs.time)
    if (ours && theirs && isList(path)) {
      const merged = mergeList(path, known.lists[path] ?? null, textOf(path)!, texts[path]!, oursIsLater)
      put(path, merged, Date.now())
      if (merged !== texts[path]) changes.push({ path, text: merged, was: theirs.hash })
      else agree(path)
    } else if (ours && oursIsLater) changes.push({ path, text: textOf(path), was: theirs?.hash ?? null })
    // Changed on one side and taken away on the other: what is left is kept.
    else if (theirs) {
      put(path, texts[path]!, theirs.time)
      agree(path)
    }
  }
  // In storage before it is called alike, or a phone that dies here would take what is missing for taken away.
  await saved()
  await keepLast()

  while (changes.length > 0) {
    const piece: FileChange[] = []
    for (let size = 0; changes.length > 0 && size < PIECE; ) {
      piece.push(changes.shift()!)
      size += piece.at(-1)!.text?.length ?? 0
    }
    const { refused } = await askFor<{ refused: string[] }>('POST', '/api/bank/andra', { format: SYNC_FORMAT, changes: piece })
    if (refused.length > 0) again = true
    for (const { path, text } of piece) {
      if (refused.includes(path)) continue
      // As it was sent: written again here since then, it is a change of its own.
      if (textOf(path) === text) agree(path)
      else again = true
    }
    await keepLast()
  }
  return again
}

/** The stores' logos, which no file names. */
const LOGOS = ['butiker/willys.png', 'butiker/citygross.png']
export function namedPictures(): string[] {
  const named = new Set(LOGOS)
  for (const path of textPaths()) {
    if (/^data\/((recipes|ingredients|katalog|marinader|saser)\/|varor\.json$)/.test(path)) for (const file of picturesIn(textOf(path)!)) named.add(file)
  }
  return [...named]
}

const PARALLEL = 4

async function syncPictures(state: BankState, onProgress: (p: Progress) => void): Promise<void> {
  const named = namedPictures()
  dropOld(named)
  const theirs = state.pictures
  const own = named.filter((file) => {
    const here = pictures.get(file)
    return here !== undefined && (here.startsWith('egen-') || !(file in theirs)) && !LOGOS.includes(file)
  })
  for (const file of own) {
    const { version } = await askFor<{ version: string }>('POST', '/api/bank/bild', { file, base64: await pictureBytes(file) })
    pictureCame(file, version)
  }
  const wanted = named.filter((file) => file in theirs && pictures.get(file) !== theirs[file] && !own.includes(file))
  if (wanted.length === 0) return
  for (const folder of new Set(wanted.map((file) => file.split('/').slice(0, -1).join('/')))) {
    await Filesystem.mkdir({ path: folder ? `${PICTURE_DIR}/${folder}` : PICTURE_DIR, directory: Directory.Data, recursive: true }).catch(() => undefined) // already there
  }
  const { base, headers } = await pictureAddress()
  const { uri } = await Filesystem.getUri({ path: PICTURE_DIR, directory: Directory.Data })
  const total = wanted.length
  let done = 0
  let failed = 0
  onProgress({ done, total })
  const worker = async () => {
    for (let file = wanted.shift(); file; file = wanted.shift()) {
      try {
        await FileTransfer.downloadFile({ url: `${base}${file}`, headers, path: `${uri}/${file}` })
        pictureCame(file, theirs[file]!)
      } catch {
        failed++
      }
      onProgress({ done: ++done, total })
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker))
  await saved()
  if (failed > 0) throw new Error(say('{0} av {1} bilder kom inte fram. De hämtas nästa gång.', failed, total))
}

/** The first time through a good many thousand things come; later mostly nothing. */
export async function syncBank(onProgress: (p: Progress) => void): Promise<void> {
  for (let round = 0; round < 5; round++) {
    const { mark } = await readLast()
    const quiet = mark !== undefined && !(await waiting())
    const state = await askFor<BankState | { same: true }>('GET', `/api/bank/lage${quiet ? `?har=${mark}` : ''}`)
    if ('same' in state) return
    if (state.format !== SYNC_FORMAT) throw new Error(say('Appen och programmet på datorn har olika versioner. Uppdatera båda.'))
    const again = await filesOnce(state)
    tell('computer')
    if (again) continue
    await syncPictures(state, onProgress)
    tell('computer')
    const known = await readLast()
    // Nothing had to be sent, so what the computer said still holds.
    known.mark = (await waiting()) ? undefined : state.mark
    await keepLast()
    if (Object.keys(state.files).length === Object.keys(known.files).length && Object.entries(state.files).every(([p, m]) => known.files[p] === m.hash)) return
  }
}
