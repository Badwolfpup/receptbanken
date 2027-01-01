/**
 * The steps changed by the user (2026-12-30: "utan att vara tvungen att gå hit"): another text, another clip, moved,
 * added, taken away, or passed over in Laga-läget. Here is what that does to the recipe; the page is
 * components/StepEditor.tsx.
 *
 * What is edited is the list as it is shown, with what the program sets in itself (cooking the rice, laying up).
 * Such a step is written into the recipe only when it must be to come out as the user left it, and then only for
 * what the dish is eaten with now: with something else chosen the program places its own as before.
 *
 * The small steps (`moments`) are each a part of one of the recipe's `steps` (`of`). When one is changed that text
 * is changed with it, sentence by sentence, so what is not touched keeps its fuller wording.
 */
import { hasMethods, type Method } from './method.ts'
import type { ClipSpec, Moment, Recipe, Step } from './schema.ts'
import { isPlanned, plannedMoments, plannedSteps, sideOf, textShown } from './stepPlan.ts'
import type { CatalogShelf, PantryIngredient } from './schema.ts'

type Data = { pantry: readonly PantryIngredient[]; shelves: readonly CatalogShelf[] }

/** Which of the recipe's lists is being changed. */
export type StepList = 'moments' | 'steps' | 'airfryerSteps'

/** What Laga-läget goes by, with this way of cooking. */
export const listOf = (recipe: Recipe, method: Method): StepList =>
  method === 'airfryer' && hasMethods(recipe) ? 'airfryerSteps' : recipe.moments ? 'moments' : 'steps'

export type EditRow = {
  id: number
  /** Its place in the recipe's list; absent for a new one and for one the program sets in. */
  from?: number
  text: string
  /** Null: nothing decided. */
  clips: readonly ClipSpec[] | null
  hidden?: true
  /** Set in by the program: cooking what the dish is eaten with, or laying it up. */
  brought?: 'side' | 'serving'
}

export function editRows(recipe: Recipe, list: StepList, data: Data): EditRow[] {
  const shown = list === 'moments' ? (plannedMoments(recipe, data) ?? []) : plannedSteps(recipe, list === 'steps' ? 'ugn' : 'airfryer', data)
  return shown.map((s, id) => ({
    id,
    text: s.text,
    clips: s.clips ?? (s.clip ? [s.clip] : null),
    ...(s.from === undefined ? { brought: s.serving ? 'serving' : 'side' } : { from: s.from }),
    ...(s.hidden ? { hidden: true } : {}),
  }))
}

// --- a changed text, with the recipe's {words} kept -------------------------------

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** The recipe's text cut at its {words}, each part with what it is shown as. */
function segments(raw: string, show: (raw: string) => string): { raw: string; shown: string }[] {
  const parts = raw.split(/(\{[^}]+\})/).filter(Boolean).map((part, i) => {
    if (!part.startsWith('{')) return { raw: part, shown: part }
    if (part === '{koka}') return { raw: part, shown: i === 0 ? show(part) : lower(show(part)) }
    return { raw: part, shown: show(`¤${part}¤`).replaceAll('¤', '') }
  })
  // One that says nothing now takes the space before it along, or after it when it stands first.
  parts.forEach((part, i) => {
    if (part.shown || !part.raw.startsWith('{')) return
    const before = parts[i - 1], after = parts[i + 1]
    if (before?.raw.endsWith(' ') && !before.raw.startsWith('{')) {
      before.raw = before.shown = before.raw.slice(0, -1)
      part.raw = ` ${part.raw}`
    } else if (!before && after?.raw.startsWith(' ')) {
      after.raw = after.shown = after.raw.slice(1)
      part.raw += ' '
    }
  })
  return parts
}

/** `next` as the recipe is to have it, when `raw` was what it had: a {word} the user has not touched stays one. */
export function retext(raw: string, next: string, show: (raw: string) => string): string {
  const parts = segments(raw, show), was = parts.map((p) => p.shown).join('')
  if (was !== show(raw) || was === next) return was === next ? raw : next
  let head = 0
  while (head < was.length && was[head] === next[head]) head++
  let tail = 0
  while (tail < Math.min(was.length, next.length) - head && was[was.length - 1 - tail] === next[next.length - 1 - tail]) tail++
  // Never the middle of a word that stands for something.
  const spans: { raw: string; shown: string; at: number; end: number }[] = []
  let at = 0
  for (const p of parts) spans.push({ ...p, at, end: (at += p.shown.length) })
  const tokens = spans.filter((s) => s.raw !== s.shown)
  for (const t of tokens) if (t.at < head && t.end > head) head = t.at
  for (const t of tokens) if (t.end > was.length - tail && t.at < was.length - tail) tail = was.length - t.end
  const cut = (from: number, to: number) =>
    spans.filter((s) => (s.raw === s.shown ? s.end > from && s.at < to : s.at >= from && s.end <= to)).map((s) => (s.raw === s.shown ? s.raw.slice(Math.max(0, from - s.at), to - s.at) : s.raw)).join('')
  let middle = next.slice(head, next.length - tail)
  for (const t of tokens) {
    if (t.at < head || t.end > was.length - tail || t.shown.trim().length < 4) continue
    middle = middle.replace(t.shown, () => t.raw)
  }
  return cut(0, head) + middle + (tail ? cut(was.length - tail, was.length) : '')
}

// --- the rows back into the recipe ------------------------------------------------

type Written = Moment & Exclude<Step, string>
/** `told`: a step of the program's own that the user moved or reworded, so that the text must say it too. */
type Item = { old?: number; step: Written; told?: boolean }

const asWritten = (s: Step | Moment): Written => (typeof s === 'string' ? { text: s } : s)
const plainly = (s: Written): Step => (Object.keys(s).length === 1 ? s.text : s)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const looksLike = (rows: readonly EditRow[]) => JSON.stringify(rows.map((r) => [r.text, r.clips ?? [], r.hidden ?? false]))

function clothe(base: Written, row: EditRow, list: StepList): Written {
  const { clip: _, clips: __, ...rest } = base
  if (!row.clips) return rest
  if (list !== 'moments') return { ...rest, clips: [...row.clips] }
  return row.clips.length === 1 ? { ...rest, clip: row.clips[0]! } : row.clips.length ? { ...rest, clips: [...row.clips] } : rest
}

/**
 * The recipe with its list as `rows` says. `rows` came from `editRows` of the same recipe. What the program sets in
 * (`brought`) can be changed, moved and hidden but not left out: it would be set in again.
 */
export function withRows(recipe: Recipe, list: StepList, rows: readonly EditRow[], data: Data): Recipe {
  const next = rowsInto(recipe, list, rows, data)
  return isPlanned(recipe) && !isPlanned(next) ? rowsInto(recipe, list, rows, data, true) : next
}

function rowsInto(recipe: Recipe, list: StepList, rows: readonly EditRow[], data: Data, follows = recipe.follows): Recipe {
  const before = editRows(recipe, list, data)
  if (same(before, rows)) return recipe
  const raw = (recipe[list] ?? []).map(asWritten)
  const mix = list === 'moments' && before.some((b) => b.brought === 'serving') && recipe.serve?.mix
  const show = textShown(recipe, data, mix ? [...raw, { text: mix }] : raw)
  const side = sideOf(recipe, data)
  const koka = show('{koka}')

  const written = (row: EditRow): Written => {
    const was = before.find((b) => b.id === row.id && b.from === row.from && b.brought === row.brought)
    let base: Written
    if (row.from !== undefined) base = raw[row.from]!
    else if (row.brought === 'side') {
      const at = was!.text.lastIndexOf(lower(koka))
      base = { text: at > 0 ? `${was!.text.slice(0, at)}{koka}` : '{koka}', for: [side!.kind], cooks: true }
    } else if (row.brought === 'serving') {
      const text = side ? was!.text.replaceAll(side.eaten.the, '{bas}') : was!.text
      base = { text, serves: true, ...(side ? { for: [side.kind] } : {}) }
    } else base = { text: '' }
    const { hidden: _, ...rest } = base
    const next: Written = { ...rest, text: !was ? row.text.trim() : was.text === row.text ? base.text : retext(base.text, row.text.trim(), show), ...(row.hidden ? { hidden: true } : {}) }
    return was && row.from !== undefined && same(was.clips, row.clips) ? next : clothe(next, row, list)
  }

  const told = (row: EditRow): boolean => {
    const was = before.findIndex((b) => b.id === row.id), at = rows.indexOf(row)
    const first = (list: readonly EditRow[], other: readonly EditRow[]) => list.filter((a) => other.some((b) => b.id === a.id)).map((a) => a.id)
    return before[was]!.text !== row.text || !same(first(before.slice(0, was), rows), first(rows.slice(0, at), before))
  }

  const shown = new Set(before.flatMap((b) => (b.from === undefined ? [] : [b.from])))
  const build = (withSide: boolean, withServing: boolean): { items: Item[]; recipe: Recipe } => {
    const items = rows
      .filter((r) => (r.brought === 'side' ? withSide : r.brought === 'serving' ? withServing : true))
      .map((r): Item => ({ ...(r.from === undefined ? {} : { old: r.from }), step: written(r), ...(r.brought && told(r) ? { told: true } : {}) }))
    // Those for another side or another cut of meat are not on the page: each stays after the one it stood after.
    raw.forEach((step, old) => {
      if (shown.has(old)) return
      let at = -1
      for (let back = old - 1; back >= 0 && at < 0; back--) at = items.findIndex((i) => i.old === back)
      items.splice(at + 1, 0, { old, step })
    })
    return { items, recipe: { ...recipe, ...(follows ? { follows } : {}), [list]: list === 'moments' ? items.map((i) => i.step) : items.map((i) => plainly(i.step)) } }
  }
  const wanted = looksLike(rows)
  const ways = ([[false, false], [true, false], [false, true], [true, true]] as const).map(([a, b]) => build(a, b))
  const { items, recipe: next } = ways.find((w) => looksLike(editRows(w.recipe, list, data)) === wanted) ?? ways[3]!

  if (list === 'moments') {
    const { steps, of } = follow(recipe.steps, raw, items)
    return { ...next, steps, moments: items.map(({ step: { of: _, ...step } }, i) => (of[i] ? { ...step, of: of[i] } : step)) }
  }
  if (list === 'steps' && recipe.moments) {
    return { ...next, moments: recipe.moments.map(({ of, ...m }) => { const at = places(of, (k) => items.findIndex((i) => i.old === k)); return at ? { ...m, of: at } : m }) }
  }
  return next
}

/** Where the texts `of` have gone; nothing when none is left. */
function places(of: readonly number[] | undefined, at: (k: number) => number): number[] | undefined {
  const now = (of ?? []).map(at).filter((n) => n >= 0).sort((a, b) => a - b)
  return now.length ? now : undefined
}

// --- the text follows the small steps ---------------------------------------------

const sentences = (text: string): string[] => text.split(/(?<=[.!?]|\{skär\}|\{koka\})\s+(?=[\p{Lu}{])/u)

/** The words that say what a sentence is about, cut short so that "löken" is "lök". */
const about = (text: string): Set<string> => new Set((text.toLowerCase().match(/\{[^}]+\}|[\p{L}]{3,}/gu) ?? []).filter((w) => !/^(och|upp|med|den|det|för|till|som|tills|the|and|with|until|for)$/.test(w)).map((w) => (w.startsWith('{') ? w : w.slice(0, 5))))
const likeness = (part: string, whole: string): number => {
  const words = about(part), there = about(whole)
  const hit = [...words].filter((w) => there.has(w) || [...there].some((t) => w.length >= 3 && t.length >= 3 && !w.startsWith('{') && (t.startsWith(w.slice(0, 4)) || w.startsWith(t.slice(0, 4)))))
  // One of the recipe's {words} says more than an ordinary one.
  const weight = (list: Iterable<string>) => [...list].reduce((sum, w) => sum + (w.startsWith('{') ? 2 : 1), 0)
  return words.size ? weight(hit) / weight(words) : 0
}
/** Never both on the page: with and without bone, for potatoes and for the rest. */
const apart = (a: Written, b: Written): boolean =>
  Boolean(a.when && b.when && a.when !== b.when) ||
  Boolean(a.for && b.for && !a.for.some((k) => b.for!.includes(k))) ||
  Boolean(a.for?.every((k) => b.not?.includes(k))) || Boolean(b.for?.every((k) => a.not?.includes(k)))

/** Which of `steps` each small step is a part of, read off the words, in the order they come. For a recipe whose steps nobody has tied together. */
export function tied(moments: readonly Moment[], steps: readonly Step[]): (number[] | undefined)[] {
  const texts = steps.map(asWritten)
  const score = moments.map((m) => texts.map((s) => (apart(m, s) ? 0 : Math.max(likeness(m.text, s.text), ...sentences(s.text).map((x) => likeness(m.text, x) * 1.2)))))
  // The best way through, never going back: a small step may skip ahead but not return.
  const best: number[][] = [], came: number[][] = []
  moments.forEach((_, i) => {
    best.push([]); came.push([])
    texts.forEach((__, j) => {
      let from = 0
      for (let k = 1; i > 0 && k <= j; k++) if (best[i - 1]![k]! >= best[i - 1]![from]!) from = k
      best[i]!.push(score[i]![j]! + (i > 0 ? best[i - 1]![from]! : 0))
      came[i]!.push(from)
    })
  })
  const out: (number[] | undefined)[] = moments.map(() => undefined)
  let j = best.length ? best.at(-1)!.indexOf(Math.max(...best.at(-1)!)) : 0
  for (let i = moments.length - 1; i >= 0; i--) {
    if (score[i]![j]! >= 0.3) {
      // The same thing written once more, for the other cut or the other side.
      const here = [j]
      for (const k of score[i]!.map((_, k) => k).sort((a, b) => score[i]![b]! - score[i]![a]!)) if (score[i]![k]! >= 0.3 && here.every((h) => apart(texts[k]!, texts[h]!))) here.push(k)
      out[i] = here.sort((a, b) => a - b)
    }
    j = came[i]![j]!
  }
  return out
}

/** The longest run of the old order still in order: the others are the ones that were moved. */
function stayed(items: readonly Item[]): Set<Item> {
  const old = items.filter((i) => i.old !== undefined)
  const length = old.map(() => 1), prev = old.map(() => -1)
  old.forEach((a, i) => {
    for (let j = 0; j < i; j++) if (old[j]!.old! < a.old! && length[j]! + 1 > length[i]!) [length[i], prev[i]] = [length[j]! + 1, j]
  })
  const out = new Set<Item>()
  for (let i = length.indexOf(Math.max(0, ...length)); i >= 0; i = prev[i]!) out.add(old[i]!)
  return out
}

const ended = (text: string) => (/([.!?:]|\{skär\}|\{koka\})$/.test(text) ? text : `${text}.`)
/** "När cirka 15 minuter är kvar: …" is said after what it counts from. */
const later = (text: string) => /^[^:.]{5,40}: /.test(text)

type Paragraph = { step: Written; key: number }

/** The recipe's text after the small steps have become `items`, and which part of it each is in then. */
function follow(steps: readonly Step[], old: readonly Moment[], items: readonly Item[]): { steps: Step[]; of: (number[] | undefined)[] } {
  if (old.every((m) => m.of === undefined)) return { steps: [...steps], of: items.map(() => undefined) }
  const owners = (key: number) => old.flatMap((m, i) => (m.of?.includes(key) ? [i] : []))
  const still = stayed(items)
  let fresh = steps.length
  const key = new Map<Item, readonly number[]>()
  /** A text of its own, moved whole. */
  const whole = new Set<Item>()
  for (const item of items) {
    const of = item.old === undefined ? undefined : old[item.old]!.of
    if (of === undefined) continue
    if (still.has(item)) key.set(item, of)
    else if (of.every((k) => owners(k).length === 1)) {
      key.set(item, of)
      whole.add(item)
    }
  }
  items.forEach((item, i) => {
    if (key.has(item) || item.step.serves || (item.old !== undefined && old[item.old]!.of === undefined)) return
    if (item.old === undefined && item.step.cooks) {
      if (!item.told) return
      key.set(item, [fresh++])
      whole.add(item)
      return
    }
    const near = [...items.slice(0, i).reverse(), ...items.slice(i + 1)].find((n) => key.has(n) && !n.step.cooks && !whole.has(n))
    if (near) key.set(item, key.get(near)!)
  })

  const paragraphs: Paragraph[] = steps.flatMap((s, k): Paragraph[] => {
    const text = rewritten(asWritten(s).text, owners(k).map((i) => ({ old: i, text: old[i]!.text })), items.filter((i) => key.get(i)?.includes(k)))
    return text ? [{ step: { ...asWritten(s), text }, key: k }] : []
  })
  for (const item of whole) for (const k of key.get(item)!) {
    const at = items.indexOf(item)
    const had = paragraphs.findIndex((p) => p.key === k)
    const { clip: _, clips: __, hidden: ___, of: ____, ...bare } = item.step
    const [moved] = had >= 0 ? paragraphs.splice(had, 1) : [{ step: bare, key: k }]
    const there = (list: readonly Item[]) => list.flatMap((n) => key.get(n) ?? []).find((n) => n !== k && paragraphs.some((p) => p.key === n))
    const prev = there(items.slice(0, at).reverse()), next = there(items.slice(at + 1))
    const place = (n: number) => paragraphs.findIndex((p) => p.key === n)
    if (prev === undefined && next === undefined) paragraphs.push(moved!)
    else if (prev === undefined || (prev === next && !later(moved!.step.text))) paragraphs.splice(place(next!), 0, moved!)
    else paragraphs.splice(place(prev) + 1, 0, moved!)
  }
  if (paragraphs.length === 0) return { steps: [...steps], of: items.map(() => undefined) }
  return {
    steps: paragraphs.map((p) => plainly(p.step)),
    of: items.map((i) => places(key.get(i), (k) => paragraphs.findIndex((p) => p.key === k))),
  }
}

/** What a sentence of the recipe's says, and which sentences of which small steps say it. */
type Part = { text: string; of: { old: number; nth: number }[]; more: string[] }

/** One of the recipe's texts, now that the small steps `was` in it have become `now`. Empty when nothing is left of it. */
function rewritten(text: string, was: readonly { old: number; text: string }[], now: readonly Item[]): string {
  if (same(was.map((w) => [w.old, w.text]), now.map((n) => [n.old, n.step.text]))) return text
  const earlier = new Map(was.map((w) => [w.old, sentences(w.text)]))
  const parts = sentences(text).map((s): Part => ({ text: s, of: [], more: [] }))
  let last = 0
  for (const [old, said] of earlier) {
    said.forEach((sentence, nth) => {
      const score = parts.map((p, i) => likeness(sentence, p.text) + (i >= last ? 0.05 : 0))
      const at = score.indexOf(Math.max(...score))
      if (score[at]! < 0.3) return
      parts[at]!.of.push({ old, nth })
      last = at
    })
  }
  // What none of them says: how the dish is served stays last, the rest with the sentence it is said after.
  const tail: string[] = []
  while (parts.length && !parts.at(-1)!.of.length && /^(servera|serve)\b/i.test(parts.at(-1)!.text)) tail.unshift(parts.pop()!.text)
  const lead: string[] = [], told: Part[] = []
  for (const p of parts) {
    if (p.of.length) told.push(p)
    else (told.at(-1)?.more ?? lead).push(p.text)
  }

  const owns = (p: Part, n: Item) => p.of.some((o) => o.old === n.old)
  /** The sentence as it is to be; null when it can no longer be told in one. */
  const renewed = (p: Part): string | null => {
    const here = now.filter((n) => owns(p, n)), owners = [...new Set(p.of.map((o) => o.old))].sort((a, b) => a - b)
    if (!same(here.map((n) => n.old), owners)) return null
    let sentence = p.text
    for (const { old, nth } of p.of) {
      const before = earlier.get(old)!, after = sentences(here.find((n) => n.old === old)!.step.text)
      if (same(before, after)) continue
      if (before.length !== after.length || before.some((s, k) => s !== after[k] && !told.some((q) => q.of.some((o) => o.old === old && o.nth === k)))) return null
      const from = before[nth]!.replace(/[.!]$/, ''), to = after[nth]!.replace(/[.!]$/, '')
      const at = sentence.toLowerCase().indexOf(from.toLowerCase())
      if (from === to) continue
      if (at < 0) return null
      sentence = ended(sentence.slice(0, at) + (at === 0 ? to : lower(to)) + sentence.slice(at + from.length))
    }
    return sentence
  }
  const kept = new Map(told.flatMap((p) => { const s = renewed(p); return s === null ? [] : [[p, s] as const] }))
  // A small step that has to say one of its sentences itself says all of them, so those go too.
  for (let before = -1; before !== kept.size; ) {
    before = kept.size
    for (const n of now) if (told.some((p) => owns(p, n) && !kept.has(p))) for (const p of told) if (owns(p, n)) kept.delete(p)
  }

  // The text need not tell things in quite the order they are done; it is left so as long as nothing was moved.
  const olds = now.flatMap((n) => n.old ?? []), calm = same(olds, [...olds].sort((a, b) => a - b))
  const out: { text: string; at: number }[] = []
  const put = (at: number, ...texts: string[]) => out.push(...texts.map((text) => ({ text, at })))
  const said = new Set<Part>()
  now.forEach((item, i) => {
    const after = out.at(-1)?.at ?? -1
    const mine = item.old === undefined ? [] : told.filter((p) => owns(p, item))
    if (!mine.length) {
      // Not found in the text, and as it was: then it is not missed there either.
      if (item.old === undefined || !earlier.has(item.old) || !same(earlier.get(item.old), sentences(item.step.text))) put(after, ended(item.step.text))
      return
    }
    if (!kept.has(mine[0]!)) put(told.indexOf(mine[0]!), ended(item.step.text))
    for (const p of mine) {
      if (said.has(p) || (!kept.has(p) && now.slice(i + 1).some((n) => owns(p, n)))) continue
      said.add(p)
      const words = kept.get(p)
      put(told.indexOf(p), ...(words === undefined ? [] : [words]), ...p.more)
    }
  })
  if (calm) out.sort((a, b) => a.at - b.at)
  return [...lead, ...out.map((o) => o.text), ...tail].join(' ')
}
