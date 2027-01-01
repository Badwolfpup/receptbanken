import { imageUrl } from '../api.ts'
import { recipeHref } from '../routing.ts'
import { clipsOn } from '../clipsOn.ts'
import { hasClips, totalMinutes, type Recipe } from '../schema.ts'
import { formatKcal, formatMinutes } from '../format.ts'
import { Stars } from './Stars.tsx'
import { formatYield, isBaking, perOne } from '../baking.ts'
import { BOWL_CLASS, bandText, bandVerdict } from '../bands.ts'
import { say } from '../language.ts'

type Props = {
  recipe: Recipe
  /** Stagger index for the entry animation. */
  index: number
}

/**
 * A rounded photo, the title, and the calories in a bowl coloured by the band —
 * salvia inside it, rosa over it — so the list can be read for "what fits" at a glance.
 */
export function RecipeCard({ recipe, index }: Props) {
  const src = imageUrl(recipe)
  const kcal = recipe.nutrition.perServing.kcal
  const verdict = bandVerdict(kcal)

  return (
    <a
      href={recipeHref(recipe.id)}
      className="rise group flex flex-col gap-3 rounded-[22px] focus-visible:outline-offset-4"
      style={{ animationDelay: `${Math.min(index, 12) * 55}ms` }}
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-[22px] bg-sunk">
        {src ? (
          <img
            src={src}
            alt={recipe.image?.alt ?? recipe.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-[900ms] ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="h-full" />
        )}

        {clipsOn && hasClips(recipe) && (
          <span
            title={say('Har klipp i Laga-läget')}
            className="absolute bottom-3 left-3 rounded-full bg-raised/90 px-2.5 py-1 font-sans text-[0.8rem] font-semibold text-accent"
          >
            {say('Klipp')}
          </span>
        )}
        {recipe.meta.verified && (
          <span
            title={say('Siffrorna är kontrollerade')}
            className="absolute top-3 right-3 rounded-full bg-raised/90 px-2.5 py-1 font-sans text-[0.8rem] font-semibold text-teal"
          >
            {say('Kontrollerad')}
          </span>
        )}
      </div>

      <div className="flex items-start justify-between gap-3">
        <h3 className="wonk font-display text-[1.35rem] leading-[1.15] font-semibold text-balance text-ink transition-colors group-hover:text-accent">
          {recipe.title}
        </h3>
        {!isBaking(recipe) && (
          <span
            title={bandText(kcal) || undefined}
            className={`bowl numerals shrink-0 px-3 pt-0.5 pb-1.5 font-sans text-[1.05rem] font-bold ${BOWL_CLASS[verdict]}`}
          >
            {formatKcal(kcal)}
          </span>
        )}
      </div>

      <Stars rating={recipe.meta.rating} />

      <p className="line-clamp-2 font-sans text-[0.95rem] leading-relaxed text-ink-soft">{recipe.description}</p>

      <p className="font-sans text-[0.9rem] text-ink-faint">
        {[formatYield(recipe), totalMinutes(recipe) > 0 && formatMinutes(totalMinutes(recipe)), isBaking(recipe) && say('{0} kcal {1}', formatKcal(kcal), perOne(recipe))].filter(Boolean).join(', ')}
      </p>
    </a>
  )
}
