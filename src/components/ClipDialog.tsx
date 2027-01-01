import { useEffect, useMemo, useRef, useState } from 'react'
import { buildClips, looksFor, needsNoFood, type StepClips } from '../../mobile/clips/recept.mjs'
import { LOOK_WORDS, SCENE_GROUPS, SCENE_WORDS, looksOfWord, looksToChoose } from '../clipWords.ts'
import type { ClipSpec } from '../schema.ts'
import { lockScroll } from '../scrollLock.ts'
import { clipName } from '../stepClips.ts'
import { definite } from '../stepWords.ts'
import { ClipStill, ClipView } from './ClipView.tsx'
import { say, word as known } from '../language.ts'

type Props = {
  number: number
  text: string
  /** What the step has now, chosen or suggested. */
  clips: readonly ClipSpec[]
  suggested: boolean
  /** The clips of the steps before it. */
  before: readonly StepClips[]
  side: string | null
  /** The recipe's ingredients: their foods come first. */
  names: readonly string[]
  /** An ingredient that has just been added, which this is about: only what can be done to it is offered, and it is chosen at once. */
  food?: string | undefined
  busy: boolean
  onSave: (clips: ClipSpec[]) => void
  onClose: () => void
}

/** The most a step can have: longer than this nobody waits for the first to come round again. */
export const MAX_CLIPS = 6
const FIELD = 'min-h-11 rounded-[12px] border px-4 font-sans text-[0.95rem]'

/** Clips that name no food, and are still of one: nobody cracks an egg in a dish without. */
const ONLY_FOR: Readonly<Record<string, readonly string[]>> = { knacka: ['agg'], stekAgg: ['agg'], kokaAgg: ['agg'], skalla: ['steklok'], sjudKorv: ['korv', 'wiener'] }

/**
 * The clips of one step (2026-12-29, the user): what it shows now, going round, and a way to add: first what is done,
 * then with what. Saved to the recipe and seen in Laga-läget.
 */
export function ClipDialog({ number, text, clips: start, suggested, before, side, names, food, busy, onSave, onClose }: Props) {
  const [clips, setClips] = useState<ClipSpec[]>([...start])
  /** Adding: which kind of thing, then which scene, then the foods. */
  const [adding, setAdding] = useState(start.length === 0)
  const [wanted, setGroup] = useState<(typeof SCENE_GROUPS)[number]>('Förbered')
  const [scene, setScene] = useState<string | null>(null)
  const [foods, setFoods] = useState<string[]>([])
  const changed = JSON.stringify(clips) !== JSON.stringify(start)

  /** One step back, or out. */
  const back = () => {
    if (scene) {
      setScene(null)
      setFoods([])
    } else if (adding && clips.length > 0) setAdding(false)
    else onClose()
  }
  const backRef = useRef(back)
  useEffect(() => {
    backRef.current = back
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Captured: the steps it was opened over have their own (StepEditor.tsx).
      e.stopImmediatePropagation()
      backRef.current()
    }
    window.addEventListener('keydown', onKey, true)
    const unlock = lockScroll()
    return () => {
      window.removeEventListener('keydown', onKey, true)
      unlock()
    }
  }, [])

  // What the step's own words name counts too: it may be written before the ingredients are.
  const inRecipe = useMemo(() => new Set([...[...(food ? [food] : []), ...names].flatMap(looksToChoose), ...(text.toLowerCase().match(/[\p{L}]{3,}/gu) ?? []).flatMap((w) => looksOfWord(w) ?? [])]), [names, food, text])
  /** How the new ingredient looks in a scene, if it can be shown there. */
  const lookIn = (id: string, name: string): string | undefined => looksToChoose(name).find((l) => looksFor(id)?.includes(l))
  /** The food a scene's card shows: the recipe's own when it has one it can show. */
  const sampleOf = (id: string): string | undefined => {
    const word = SCENE_WORDS[id]!
    if (!word.sample) return undefined
    const given = food && lookIn(id, food)
    if (given) return given
    if (word.many && word.sample.split('+').every((l) => inRecipe.has(l))) return word.sample
    return looksFor(id)?.find((l) => inRecipe.has(l)) ?? word.sample
  }
  /**
   * What is offered (2026-12-30, the user: nobody slits a baguette when it is celery they have added, nor peels a zucchini the
   * recipe has not got): what can be done to the new ingredient, else to something in the recipe, or to nothing in particular.
   */
  const suits = (id: string): boolean => {
    const only = ONLY_FOR[id]
    if (food) return only ? looksToChoose(food).some((l) => only.includes(l)) : !!lookIn(id, food)
    return only ? only.some((l) => inRecipe.has(l)) : !SCENE_WORDS[id]!.sample || !!looksFor(id)?.some((l) => inRecipe.has(l))
  }
  // A recipe being written, with no ingredients yet.
  const every = !food && inRecipe.size === 0
  const offered = Object.keys(SCENE_WORDS).filter((id) => every || suits(id))
  const groups = SCENE_GROUPS.filter((g) => offered.some((id) => SCENE_WORDS[id]!.group === g))
  const group = groups.includes(wanted) ? wanted : groups[0]
  const scenes = offered.filter((id) => {
    if (SCENE_WORDS[id]!.group !== group) return false
    const what = sampleOf(id)
    return buildClips([...before, [...clips, { scene: id, ...(what ? { what } : {}) }]], side).at(-1) != null && !(id === 'hallOver' && !clips.some((c) => c.scene === 'laggUpp'))
  })

  const add = (clip: ClipSpec) => {
    setClips([...clips, clip])
    setAdding(false)
    setScene(null)
    setFoods([])
  }
  const chooseScene = (id: string) => {
    const given = food && lookIn(id, food)
    if (needsNoFood(id) && !SCENE_WORDS[id]!.sample) add({ scene: id })
    else if (given && !SCENE_WORDS[id]!.many) add({ scene: id, what: given })
    else {
      setScene(id)
      if (given) setFoods([given])
    }
  }
  const word = scene ? SCENE_WORDS[scene]! : null
  const looks = scene ? (looksFor(scene) ?? []) : []
  const many = word?.many ?? 1
  const chooseFood = (look: string) => {
    if (many === 1) add({ scene: scene!, what: look })
    else setFoods(foods.includes(look) ? foods.filter((f) => f !== look) : foods.length < many ? [...foods, look] : foods)
  }

  const foodCard = (look: string, i: number) => {
    const at = foods.indexOf(look)
    return (
      <button
        key={look}
        type="button"
        aria-pressed={at >= 0}
        onClick={() => chooseFood(look)}
        className={`rounded-[16px] p-2 text-left ${at >= 0 ? 'bg-accent text-paper' : 'bg-raised text-ink shadow-[0_0_0_1px_var(--rule)] hover:shadow-[0_0_0_2px_var(--accent)]'}`}
      >
        <ClipStill specs={[{ scene: scene!, what: look }]} side={side} wait={30 + i * 12} className="w-full" />
        <span className="mt-1.5 block px-1 font-sans text-[0.9rem] leading-tight">{known(LOOK_WORDS[look] ?? look)}</span>
      </button>
    )
  }
  const grid = 'mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4'

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !changed) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={say('Klipp till steg {0}', number)}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:max-h-[88vh] sm:rounded-[28px]"
      >
        <header className="flex items-center justify-between gap-4 border-b border-rule px-4 py-3 sm:px-6">
          <h2 className="font-display text-[1.3rem] font-semibold text-ink">
            {scene ? say('{0}: vad?', word!.label) : adding ? say('Vad gör man?') : say('Klipp till steg {0}', number)}
          </h2>
          <button type="button" onClick={back} className={`${FIELD} border-ink-soft text-ink hover:border-ink`}>
            {scene || (adding && clips.length > 0) ? say('Tillbaka') : say('Avbryt')}
          </button>
        </header>

        <div key={scene ?? (adding ? group : '')} className="overflow-y-auto px-4 py-5 sm:px-6">
          <p className="font-sans text-[1rem] leading-relaxed text-ink-soft">{text || (food ? groups.length > 0 && say('Välj vad man gör med {0}, så skriver programmet steget. Texten går att ändra sedan.', definite(food)) : say('Välj ett klipp, så skriver programmet steget. Texten går att ändra sedan.'))}</p>

          {!adding && (
            <div className="mt-5 grid gap-6 sm:grid-cols-[17rem_1fr]">
              <ClipView specs={[...before, clips]} side={side} className="mx-auto w-full max-w-[17rem]" />
              <div>
                <p className="font-sans text-[0.95rem] text-ink-soft">
                  {suggested && !changed ? say('Programmets förslag. Ser det rätt ut?') : clips.length > 1 ? say('Visas efter varandra i Laga-läget.') : say('Visas i Laga-läget.')}
                </p>
                <ul className="mt-2">
                  {clips.map((clip, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 border-b border-rule py-1.5 font-sans text-[1rem] text-ink">
                      <span>{clipName(clip)}</span>
                      <button
                        type="button"
                        aria-label={say('Ta bort {0}', clipName(clip))}
                        onClick={() => {
                          const left = clips.filter((_, n) => n !== i)
                          setClips(left)
                          if (left.length === 0) setAdding(true)
                        }}
                        className="size-10 shrink-0 rounded-full text-[1.2rem] text-ink-soft hover:bg-sunk hover:text-ink"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
                {clips.length < MAX_CLIPS && (
                  <button type="button" onClick={() => setAdding(true)} className={`${FIELD} mt-4 border-accent text-accent hover:bg-accent-soft`}>
                    {say('Lägg till ett klipp')}
                  </button>
                )}
              </div>
            </div>
          )}

          {adding && !scene && (
            <>
              <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label={say('Sorts moment')}>
                {groups.map((g) => (
                  <button
                    key={g}
                    type="button"
                    role="tab"
                    aria-selected={g === group}
                    onClick={() => setGroup(g)}
                    className={`${FIELD} ${g === group ? 'border-accent bg-accent text-paper' : 'border-ink-soft text-ink hover:border-ink'}`}
                  >
                    {known(g)}
                  </button>
                ))}
              </div>
              <div className={grid}>
                {scenes.map((id, i) => {
                  const what = sampleOf(id)
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => chooseScene(id)}
                      className="rounded-[16px] bg-raised p-2 text-left text-ink shadow-[0_0_0_1px_var(--rule)] hover:shadow-[0_0_0_2px_var(--accent)]"
                    >
                      <ClipStill specs={id === 'hallOver' ? [clips, { scene: id }] : [{ scene: id, ...(what ? { what } : {}) }]} side={side} wait={30 + i * 12} className="w-full" />
                      <span className="mt-1.5 block px-1 font-sans text-[0.95rem] leading-tight">{known(SCENE_WORDS[id]!.label)}</span>
                    </button>
                  )
                })}
              </div>
              {food && groups.length === 0 && <p className="mt-2 font-sans text-[1rem] leading-relaxed text-ink">{say('Det finns inget klipp med {0} än. Skriv steget själv, så visas texten i Laga-läget.', definite(food))}</p>}
            </>
          )}

          {scene && (
            <>
              {many > 1 && <p className="mt-4 font-sans text-[0.95rem] text-ink-soft">{say('Välj en eller flera, högst {0}, i den ordning de ska synas.', many)}</p>}
              <div className={grid}>{looks.filter((l) => every || inRecipe.has(l)).map(foodCard)}</div>
            </>
          )}
        </div>

        {(!scene || many > 1 || needsNoFood(scene)) && <footer className="flex flex-wrap justify-end gap-3 border-t border-rule px-4 py-3 sm:px-6">
          {scene ? (
            <>
              {needsNoFood(scene) && !food && (
                <button type="button" onClick={() => add({ scene })} className={`${FIELD} border-ink-soft text-ink hover:border-ink`}>
                  {say('Inget särskilt')}
                </button>
              )}
              {many > 1 && (
                <button
                  type="button"
                  disabled={foods.length === 0 || (!!food && !foods.some((f) => looksToChoose(food).includes(f)))}
                  onClick={() => add({ scene, what: foods.join('+') })}
                  className={`${FIELD} border-accent bg-accent font-semibold text-paper disabled:opacity-40`}
                >
                  {say('Klart')}
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => onSave([])} className={`${FIELD} border-ink-soft text-ink hover:border-ink`}>
                {text.trim() ? say('Inget klipp här') : say('Skriv själv, utan klipp')}
              </button>
              {!adding && (
                <button
                  type="button"
                  disabled={busy || clips.length === 0}
                  onClick={() => onSave(clips)}
                  className={`${FIELD} border-accent bg-accent font-semibold text-paper disabled:opacity-40`}
                >
                  {suggested && !changed ? say('Ja, det stämmer') : say('Spara')}
                </button>
              )}
            </>
          )}
        </footer>}
      </div>
    </div>
  )
}
