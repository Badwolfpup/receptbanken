import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * The demo: the web app with its /api answered in the browser from made-up data
 * (demo/mock.ts), built as a static site for GitHub Pages. Pictures are served from
 * demo/public/bilder/, which src/api.ts is told about through VITE_IMAGE_BASE.
 */
export default defineConfig({
  root: 'demo',
  base: './',
  plugins: [react(), tailwindcss()],
  define: { 'import.meta.env.VITE_IMAGE_BASE': JSON.stringify('bilder/') },
  build: {
    outDir: '../dist-demo',
    emptyOutDir: true,
  },
})
