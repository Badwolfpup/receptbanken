import { useRef, useState } from 'react'
import { uploadImage } from '../api.ts'
import type { Recipe } from '../schema.ts'
import { say } from '../language.ts'
import { Working } from './Working.tsx'

type Props = {
  recipe: Recipe
  onUpdated: (recipe: Recipe) => void
}

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']

/**
 * Replace the stock photo with your own.
 *
 * A Pexels picture of some other cook's curry is a placeholder; a photo of the
 * thing you actually made is the real record, so swapping it is one drag.
 */
export function PhotoDropzone({ recipe, onUpdated }: Props) {
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  async function send(file: File): Promise<void> {
    if (!ACCEPTED.includes(file.type)) {
      setError(say('{0} går inte att använda. Välj JPEG, PNG, WebP eller AVIF.', file.type || say('Okänt format')))
      return
    }
    setError(null)
    setBusy(true)
    try {
      onUpdated(await uploadImage(recipe.id, file))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          const file = e.dataTransfer.files[0]
          if (file) void send(file)
        }}
        className={`border border-dashed px-4 py-5 text-center transition-colors ${
          dragging ? 'border-accent bg-accent-soft' : 'border-rule'
        }`}
      >
        <p className="font-sans text-[0.82rem] text-ink-soft">
          {busy ? <Working>{say('Laddar upp…')}</Working> : say('Släpp en egen bild här')}
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="mt-2 font-sans text-[0.85rem] text-accent underline decoration-from-font underline-offset-4 hover:no-underline disabled:opacity-50"
        >
          {say('eller välj en fil')}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(',')}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void send(file)
            e.target.value = ''
          }}
        />
      </div>

      {error && (
        <p className="mt-2 font-sans text-[0.85rem] text-over">{error}</p>
      )}
    </div>
  )
}
