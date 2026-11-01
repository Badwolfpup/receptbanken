<#
    Tar bort autostarten som autostart-install.ps1 lade in.
    Servern som redan kör påverkas inte — den lever tills du loggar ut.
#>

$ErrorActionPreference = 'Stop'

$VbsPath = Join-Path ([Environment]::GetFolderPath('Startup')) 'Receptbank.vbs'

if (Test-Path $VbsPath) {
    Remove-Item $VbsPath -Force
    Write-Host 'Autostart borttagen.' -ForegroundColor Green
} else {
    Write-Host 'Ingen autostart var installerad.' -ForegroundColor DarkGray
}
