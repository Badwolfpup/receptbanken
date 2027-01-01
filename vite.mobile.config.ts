import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const NODE = { 'fs': 'fs', 'path': 'path', 'crypto': 'crypto', 'net': 'net', 'dns/promises': 'net' } as const

/**
 * The phone app's web part, built into dist-mobile for Capacitor (capacitor.config.ts). The server's own code
 * comes along (server/in-phone.ts), with the parts of node it uses swapped for the phone's (mobile/bank/node/).
 */
export default defineConfig({
  root: 'mobile',
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: 'virtual:bank', replacement: here('./server/in-phone.ts') },
      ...Object.entries(NODE).map(([name, file]) => ({ find: `node:${name}`, replacement: here(`./mobile/bank/node/${file}.ts`) })),
      { find: /^node:.*/, replacement: here('./mobile/bank/node/none.ts') },
    ],
  },
  define: {
    'process.env.RECEPTBANKEN_ROT': '"/bank"',
    'process.env': '{}',
    'import.meta.env.VITE_TELEFON': '"1"',
    // Nor an AI of its own: whoever wants one sets it going with theirs (mobile/bank/ai.ts).
    'import.meta.env.VITE_UTAN_AI': JSON.stringify(process.env.RECEPTBANKEN_NYCKEL?.includes('delning') ? '1' : ''),
    // The user's own app is Swedish, whatever the phone is set to (src/settings.ts).
    'import.meta.env.VITE_BARA_SVENSKA': JSON.stringify(process.env.RECEPTBANKEN_NYCKEL?.includes('delning') ? '' : '1'),
  },
  build: {
    outDir: '../dist-mobile',
    emptyOutDir: true,
  },
})
