import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/** The phone app's web part, built into dist-mobile for Capacitor (capacitor.config.ts). */
export default defineConfig({
  root: 'mobile',
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: '../dist-mobile',
    emptyOutDir: true,
  },
})
