import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { installMock } from './mock.ts'
import { App } from '../src/App.tsx'
import { Guide } from './Guide.tsx'

// Before anything renders: the app's /api calls are answered from demo/fixtures.json.
installMock()

const root = document.getElementById('root')
if (!root) throw new Error('#root not found')

createRoot(root).render(
  <StrictMode>
    <Guide />
    <App />
  </StrictMode>,
)
