/** The little the page may ask of the program (src/desktop.ts). */
import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopBridge } from '../src/desktop.ts'

const { name, version, ai, languages } = ipcRenderer.sendSync('om') as { name: string; version: string; ai: boolean; languages: boolean }

const bridge: DesktopBridge = {
  name,
  version,
  ai,
  languages,
  setTheme: (dark) => ipcRenderer.send('tema', dark),
  onUpdate: (listener) => {
    const heard = (_: unknown, ready: string) => listener(ready)
    ipcRenderer.on('uppdatering', heard)
    // Fetched before the page was listening, as after a reload.
    void ipcRenderer.invoke('uppdatering-klar').then((ready: string | null) => ready && listener(ready))
    return () => ipcRenderer.off('uppdatering', heard)
  },
  restart: () => ipcRenderer.send('starta-om'),
  onPhone: (listener) => {
    const heard = () => listener()
    ipcRenderer.on('telefonen', heard)
    return () => ipcRenderer.off('telefonen', heard)
  },
}

contextBridge.exposeInMainWorld('receptbanken', bridge)
