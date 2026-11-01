<#
    Ser till att receptbankens server kör. Gör inget om den redan gör det.

    Anropas från två håll: autostart vid inloggning, och start.ps1 när du öppnar
    sidan. Därför måste den vara idempotent — att köra den två gånger ska aldrig
    ge två servrar.

    Öppnar ingen webbläsare. Det gör start.ps1.
#>

$ErrorActionPreference = 'Stop'

$Port = 8273
$ApiUrl = "http://127.0.0.1:$Port/api/recipes"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Definition

# Fråga API:et, inte bara porten. Något annat kan lyssna på 8273, och då ska vi
# inte tro att receptbanken är igång.
function Test-AppUp {
    try {
        return (Invoke-WebRequest -Uri $ApiUrl -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200
    } catch {
        return $false
    }
}

if (Test-AppUp) { exit 0 }

if (-not (Test-Path (Join-Path $Root 'node_modules'))) {
    Write-Host 'Installerar beroenden, detta sker bara första gången...' -ForegroundColor Yellow
    Push-Location $Root
    try { & npm.cmd install } finally { Pop-Location }
}

$occupied = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($occupied) {
    Write-Error "Port $Port är upptagen av process $($occupied[0].OwningProcess), men svarar inte som receptbanken. Stäng den processen eller byt port i vite.config.ts."
    exit 1
}

# Starta Vite direkt via node i stället för npm.cmd. npm lägger ett cmd-skal
# emellan som blir ett synligt fönster och en process till att hålla reda på;
# node.exe med -WindowStyle Hidden ger en enda dold process.
$viteBin = Join-Path $Root 'node_modules\vite\bin\vite.js'
if (-not (Test-Path $viteBin)) {
    Write-Error "Hittar inte $viteBin. Kör 'npm install' i $Root."
    exit 1
}

# Sökvägen måste citeras för hand. Projektmappen heter "Calorie recipe" med
# mellanslag, och Start-Process citerar inte element i -ArgumentList åt en —
# node får då "C:\...\Calorie" och "recipe\node_modules\..." som två argument och
# dör tyst, vilket är extra svårt att se när fönstret är dolt. Verifierat: utan
# citattecknen svarar servern aldrig, med dem startar den på ett par sekunder.
Start-Process -FilePath 'node' -ArgumentList "`"$viteBin`"" `
    -WorkingDirectory $Root -WindowStyle Hidden

$deadline = (Get-Date).AddSeconds(60)
while (-not (Test-AppUp)) {
    if ((Get-Date) -gt $deadline) {
        Write-Error 'Servern svarade inte inom 60 sekunder. Kör "npm run dev" i en terminal för att se felet.'
        exit 1
    }
    Start-Sleep -Milliseconds 400
}

exit 0
