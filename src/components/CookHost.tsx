import { useEffect, useState } from 'react'
import { CookMode } from '../../mobile/CookMode.tsx'
import { actOnTimer, clock, cookPages, cookSteps, timerLeft } from '../../mobile/cooking.ts'
import { loadIngredients, loadShelves } from '../api.ts'
import { changeCooking, endCooking, pageKit, showCooking, useCookingNow, watchCooking, type CookingNow } from '../cook.ts'
import { say } from '../language.ts'
import type { CatalogShelf, PantryIngredient } from '../schema.ts'
import { lockScroll } from '../scrollLock.ts'

type Data = { pantry: readonly PantryIngredient[]; shelves: readonly CatalogShelf[] }

/** Laga-läget over the page, and while it is put aside a small bar that leads back to it (src/cook.ts). */
export function CookHost() {
  const now = useCookingNow()
  const [data, setData] = useState<Data | null>(null)
  const cooking = now !== null
  useEffect(() => {
    if (!cooking) return
    // Read anew for each dish: the varor may have been changed since the last.
    void Promise.all([loadIngredients(), loadShelves()]).then(([pantry, shelves]) => setData({ pantry, shelves }), () => undefined)
    return watchCooking()
  }, [cooking])
  const open = now?.open ?? false
  useEffect(() => (open ? lockScroll() : undefined), [open])
  if (!now || !data) return null
  if (!open) return <CookBar now={now} data={data} />
  return (
    <CookMode
      key={now.cooking.startedAt}
      recipe={now.recipe}
      cooking={now.cooking}
      pantry={data.pantry}
      shelves={data.shelves}
      onChange={changeCooking}
      onHome={() => showCooking(false)}
      onDone={endCooking}
      kit={pageKit}
    />
  )
}

function CookBar({ now: { recipe, cooking }, data }: { now: CookingNow; data: Data }) {
  const [at, setAt] = useState(Date.now())
  const running = cooking.timers.length > 0
  useEffect(() => {
    if (!running) return
    const tick = setInterval(() => setAt(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [running])
  const steps = cookPages(cookSteps(recipe, cooking.method ?? 'ugn', data)).length
  const next = [...cooking.timers].sort((a, b) => timerLeft(a, at) - timerLeft(b, at))[0]
  const rings = next && timerLeft(next, at) <= 0
  const button = 'min-h-11 rounded-[12px] px-4 font-sans text-[0.95rem] font-semibold'
  return (
    <div role="status" className={`fixed right-4 bottom-4 z-[45] flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-x-5 gap-y-2 rounded-[18px] px-5 py-3 text-paper shadow-2xl ${rings ? 'bg-accent' : 'bg-ink'}`}>
      <p className="min-w-0 font-sans text-[1rem] leading-snug">
        <span className="block max-w-[22rem] truncate font-semibold">{say('Du lagar {0}', recipe.title)}</span>
        <span className="numerals block text-[0.95rem] opacity-85">
          {rings ? say('Timern i steg {0} är klar', next.page) : cooking.page === 0 ? say('Ta fram') : say('Steg {0} av {1}', Math.min(cooking.page, steps), steps)}
          {next && !rings && say(', timer {0}', clock(timerLeft(next, at)))}
        </span>
      </p>
      <span className="flex gap-2">
        {rings && (
          <button type="button" onClick={() => changeCooking({ ...cooking, timers: actOnTimer(cooking.timers, next.id, 'stop') })} className={`${button} border border-paper`}>
            {say('Stäng av')}
          </button>
        )}
        <button type="button" onClick={() => showCooking(true)} className={`${button} bg-paper text-ink`}>
          {say('Fortsätt')}
        </button>
        {!rings && (
          <button type="button" onClick={endCooking} className={`${button} border border-paper/50`}>
            {say('Avsluta')}
          </button>
        )}
      </span>
    </div>
  )
}
