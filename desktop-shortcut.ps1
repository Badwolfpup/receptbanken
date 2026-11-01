<#
    Lägger en genväg till receptbanken på skrivbordet.

    Kopiera inte start.cmd dit i stället — den letar efter start.ps1 bredvid sig
    själv (%~dp0), så en kopia på skrivbordet letar på skrivbordet och misslyckas.
    En genväg kör filen där den ligger, så den fungerar.

    Skrivbordet hämtas via GetFolderPath eftersom det kan vara omdirigerat till
    OneDrive och då inte ligger under C:\Users\<namn>\Desktop.

    Ta bort genvägen som vilken fil som helst när du inte vill ha den.
#>

$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $MyInvocation.MyCommand.Definition
$Target = Join-Path $Root 'start.cmd'
$LinkPath = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Receptbank.lnk'

if (-not (Test-Path $Target)) {
    Write-Error "Hittar inte start.cmd i $Root."
    exit 1
}

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($LinkPath)
$shortcut.TargetPath = $Target
$shortcut.WorkingDirectory = $Root
$shortcut.Description = 'Öppnar receptbanken'
# 7 = minimerat. Konsollfönstret syns ett ögonblick medan servern kontrolleras;
# minimerat gör att det inte lägger sig över det man höll på med.
$shortcut.WindowStyle = 7
# Standardikonen för .cmd är en tom terminal. imageres.dll,187 är ett tallriks-
# och bestickmotiv, vilket är närmare en receptsamling.
$shortcut.IconLocation = "$env:SystemRoot\System32\imageres.dll,187"
$shortcut.Save()

Write-Host 'Genväg skapad.' -ForegroundColor Green
Write-Host "  $LinkPath" -ForegroundColor DarkGray
