import { shownAmount } from '../src/amounts.ts'
import { goodsPicture } from '../src/pictures.ts'
import type { PantryIngredient } from '../src/schema.ts'
import { extraLines, type Extra, type ShopLine } from './extras.ts'
import { ShopLogos } from './ShopLogos.tsx'
import type { Shop } from './stores.ts'
import { say } from '../src/language.ts'

type Props = {
  extras: readonly Extra[]
  pantry: readonly PantryIngredient[]
  image: (file: string) => string
  shopsOf: (line: ShopLine) => Shop[]
  onAdd: () => void
  onEdit: (id: string) => void
  onRemove: (id: string) => void
}

/** The extra varor under Har hemma, drawn as the rows over them: things to buy that no recipe asks for. In the shop they lie in their aisles. */
export function ExtraList({ extras, pantry, image, shopsOf, onAdd, onEdit, onRemove }: Props) {
  const lines = extraLines(extras, pantry)
  return (
    <>
      <h2 className="mt-10 border-b border-ink pb-1.5 font-display text-lg font-medium text-ink">{say('Extra varor')}</h2>
      {extras.length === 0 && (
        <p className="mt-2 font-sans text-[0.8rem] text-ink-faint">{say('Sådant du ska köpa som inget recept behöver.')}</p>
      )}
      <ul data-rows>
        {extras.map((extra, i) => {
          const line = lines[i]!
          const picture = goodsPicture(pantry.find((p) => p.id === extra.pantryId), extra.kind)
          return (
          <li key={extra.id} className="flex items-center gap-2 border-b border-rule">
            <button
              type="button"
              onClick={() => onEdit(extra.id)}
              aria-label={say('Ändra {0}', [shownAmount(extra.amount ?? ''), extra.name].filter(Boolean).join(' '))}
              className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left font-sans text-[0.95rem] leading-snug text-ink"
            >
              <ShopLogos shops={shopsOf(line)} image={image} />
              {picture ? <img src={picture} alt="" className="size-11 shrink-0 object-cover" /> : <span data-thumb className="size-11 shrink-0 bg-rule/40" />}
              <span className="min-w-0">
                {extra.amount && <span className="numerals font-semibold">{shownAmount(extra.amount)} </span>}
                {line.name}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onRemove(extra.id)}
              aria-label={say('Ta bort {0}', extra.name)}
              className="shrink-0 px-3 py-2 font-sans text-[1.2rem] text-ink-faint"
            >
              ×
            </button>
          </li>
          )
        })}
      </ul>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 w-full border border-ink py-3 font-sans text-[0.9rem] text-ink"
      >
        {say('+ Lägg till vara')}
      </button>
    </>
  )
}
