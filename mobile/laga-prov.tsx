import './index.css'
import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CookMode } from './CookMode.tsx'
import { startCooking } from './cooking.ts'
import { phoneKit } from './phoneKit.ts'
import { pageKit } from '../src/cook.ts'
const all = import.meta.glob('../data/recipes/*.json', { eager: true, import: 'default' }) as Record<string, any>
const id = new URLSearchParams(location.search).get('r')!
const recipe = all[`../data/recipes/${id}.json`]
function P() { const [c, set] = useState(() => startCooking(recipe, 1, undefined as never, 'ugn' as never)); const b = useRef(null); return <CookMode recipe={recipe} cooking={c} pantry={[]} shelves={[]} onChange={set} onHome={() => {}} onDone={() => {}} back={b as never} kit={new URLSearchParams(location.search).has('bred') ? pageKit : phoneKit} /> }
createRoot(document.getElementById('root')!).render(<P />)
