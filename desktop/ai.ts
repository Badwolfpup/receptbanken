/** Where the AI's key and what it has cost lie on this computer: beside the window's place, encrypted by Windows for this account. */
import { app, safeStorage } from 'electron'
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setAiHost } from '../server/ai/host.ts'
import { say } from '../src/language.ts'

const file = (name: string) => join(app.getPath('userData'), 'ai', `${name}.bin`)

/** Windows' own box for the PIN, fingerprint or face: Windows.Security.Credentials.UI, through the PowerShell that comes with Windows. */
const ASK = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Security.Credentials.UI.UserConsentVerifier, Windows.Security.Credentials.UI, ContentType = WindowsRuntime]
$task = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' } | Select-Object -First 1
function Wait-For($operation, $type) { $t = $task.MakeGenericMethod($type).Invoke($null, @($operation)); $t.Wait(); $t.Result.ToString() }
$there = Wait-For ([Windows.Security.Credentials.UI.UserConsentVerifier]::CheckAvailabilityAsync()) ([Windows.Security.Credentials.UI.UserConsentVerifierAvailability])
if ($there -ne 'Available' -or $env:RECEPTBANKEN_BARA_FRAGA) { $there; exit }
Wait-For ([Windows.Security.Credentials.UI.UserConsentVerifier]::RequestVerificationAsync($env:RECEPTBANKEN_VARFOR)) ([Windows.Security.Credentials.UI.UserConsentVerificationResult])
`

/** `only`: whether there is anything to ask with, without showing it. */
export function askWindows(why: string, only = false): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ASK, 'utf16le').toString('base64')],
      { windowsHide: true, timeout: 180_000, env: { ...process.env, RECEPTBANKEN_VARFOR: why, ...(only ? { RECEPTBANKEN_BARA_FRAGA: '1' } : {}) } },
      (error, out) => (error ? reject(new Error(say('Windows svarade inte på upplåsningen.'))) : resolve(out.trim())),
    )
  })
}

export function startAi(): void {
  setAiHost({
    read: (name) => Promise.resolve(existsSync(file(name)) ? safeStorage.decryptString(readFileSync(file(name))) : null),
    write: async (name, text) => {
      if (text === null) return rmSync(file(name), { force: true })
      if (!safeStorage.isEncryptionAvailable()) throw new Error(say('Windows kan inte kryptera nyckeln just nu.'))
      mkdirSync(join(app.getPath('userData'), 'ai'), { recursive: true })
      writeFileSync(`${file(name)}.ny`, safeStorage.encryptString(text))
      renameSync(`${file(name)}.ny`, file(name))
    },
    unlock: async (why) => {
      // A hidden trial must never put a box on the user's screen.
      if (process.env.RECEPTBANKEN_DOLD) return process.env.RECEPTBANKEN_PROVLAS !== 'nej'
      const said = await askWindows(why)
      // A computer without a PIN has nothing to ask with.
      return said === 'Verified' || said === 'DeviceNotPresent' || said === 'NotConfiguredForUser' || said === 'DisabledByPolicy'
    },
  })
}
