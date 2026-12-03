# VP-Ai Studio v2.0.1 - Restart Services
param(
    $OpenBrowser = $true
)
$StudioDir = "C:\Users\VP_Server\Desktop\VickyLive\VP-Ai_V2.0.1"
& (Join-Path $StudioDir "scripts\stop_services.ps1")
Start-Sleep -Seconds 2
& (Join-Path $StudioDir "scripts\start_services.ps1") -OpenBrowser $OpenBrowser
