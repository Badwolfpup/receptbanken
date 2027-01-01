import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/** The program's page (scripts/desktop.ts); the phone's is vite.mobile.config.ts. */
export default defineConfig({ plugins: [react(), tailwindcss()] })
