import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './typsnitt/typsnitt.css'
import './index.css'
import { App } from './App.tsx'
import { desktop } from './desktop.ts'
import { locale, say } from './language.ts'

document.documentElement.lang = locale()
document.title = say('Receptbanken')
if (desktop) document.documentElement.dataset.desktop = ''

const root = document.getElementById('root')
if (!root) throw new Error('#root not found')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
