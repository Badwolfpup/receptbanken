/**
 * First of all: a trial (RECEPTBANKEN_DOLD, scripts/desktop-prov.ts) must never show anything on
 * the user's screen, and Electron puts any error at the start in a box of its own (2026-12-28).
 */
import { app, dialog } from 'electron'

if (process.env.RECEPTBANKEN_DOLD) {
  // Nor sound: a timer rings in Laga-läget.
  app.commandLine.appendSwitch('mute-audio')
  dialog.showErrorBox = (title, text) => console.error(`error: ${title}: ${text}`)
  process.on('uncaughtException', (error) => {
    console.error('error:', error.stack)
    app.exit(3)
  })
}
