<#
    Öppnar receptbanken.

    Servern startas normalt vid inloggning (se autostart-install.ps1), så det här
    skriptet brukar bara öppna en flik. Har servern dött startas den om först —
    det är hela poängen med att gå via det här i stället för ett bokmärke.

    Det finns ingen Python här. Vite-servern levererar både sidan och API:et
    (server/api.ts) i samma process.
#>

$ErrorActionPreference = 'Stop'

$Port = 8273
$Url = "http://127.0.0.1:$Port/"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Definition

$wasUp = $false
try {
    $wasUp = (Invoke-WebRequest -Uri "${Url}api/recipes" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200
} catch {
    $wasUp = $false
}

if ($wasUp) {
    Write-Host 'Receptbanken kör redan.' -ForegroundColor DarkGray
} else {
    Write-Host 'Servern svarar inte — startar om den...' -ForegroundColor Yellow
    & (Join-Path $Root 'serve.ps1')
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'Igång igen.' -ForegroundColor Green
}

Start-Process $Url
Write-Host "Öppnar $Url" -ForegroundColor DarkGray
