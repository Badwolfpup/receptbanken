<#
    Gör så att receptbankens server startar automatiskt när du loggar in.

    Lägger en liten .vbs i Startup-mappen som startar serve.ps1 helt dolt.

    Varför Startup-mappen och inte Task Scheduler: schemaläggaren kräver oftast
    administratörsrättigheter för att registrera en uppgift, och "kör även när
    användaren inte är inloggad" vill dessutom spara ditt lösenord. Startup-mappen
    behöver ingetdera. Filen ligger synlig och kan tas bort för hand.

    Varför .vbs och inte en genväg: WScript.Shell.Run med fönsterläge 0 är det
    enda som startar PowerShell utan att ett fönster blinkar förbi vid varje
    inloggning.

    Avinstallera med autostart-remove.ps1.
#>

$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $MyInvocation.MyCommand.Definition
$StartupDir = [Environment]::GetFolderPath('Startup')
$VbsPath = Join-Path $StartupDir 'Receptbank.vbs'
$ServePath = Join-Path $Root 'serve.ps1'

if (-not (Test-Path $ServePath)) {
    Write-Error "Hittar inte serve.ps1 i $Root."
    exit 1
}

# VBScript har inga escape-tecken — ett citattecken inuti en sträng skrivs som två.
# Sökvägen måste citeras eftersom projektmappen heter "Calorie recipe" med
# mellanslag, så den blir tre citattecken på slutet: två för det avslutande
# citattecknet i sökvägen, ett för att avsluta strängen.
$runLine = 'shell.Run "powershell -NoProfile -ExecutionPolicy Bypass -File ""' +
    $ServePath + '""", 0, False'

# Kommentarerna hålls på engelska. Filen skrivs som ASCII för att Windows Script
# Host ska läsa den utan teckenproblem, och då överlever inte å, ä och ö.
$vbs = @"
' Starts the recipe bank server at logon. Created by autostart-install.ps1.
' Delete this file, or run autostart-remove.ps1, to stop.
' Run() args: 0 = hidden window, False = do not wait.
Set shell = CreateObject("WScript.Shell")
$runLine
"@

Set-Content -Path $VbsPath -Value $vbs -Encoding ASCII

Write-Host 'Autostart installerad.' -ForegroundColor Green
Write-Host "  $VbsPath" -ForegroundColor DarkGray
Write-Host ''
Write-Host 'Servern startar nu vid varje inloggning. start.cmd behovs bara om den' -ForegroundColor DarkGray
Write-Host 'har dott - den oppnar en flik och startar om servern vid behov.' -ForegroundColor DarkGray
