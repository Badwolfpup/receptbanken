import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { recipeApiPlugin } from './server/api.ts'

export default defineConfig({
  plugins: [react(), tailwindcss(), recipeApiPlugin()],
  server: {
    host: '127.0.0.1',
    port: 8273,
    // start.ps1 opens the browser; letting Vite do it too gives two tabs.
    open: false,
    // The app writes these itself; watched, a save could reload the page (Tailwind
    // reloads on any file it scanned). The API reads them fresh on every request.
    watch: { ignored: ['**/data/**', '**/drafts/**'] },
  },
  preview: {
    host: '127.0.0.1',
    port: 8273,
  },
})
