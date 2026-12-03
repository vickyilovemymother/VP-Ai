# VP-Ai Studio v2.0.1 - Watchdog & Liveness Daemon
$StudioDir = "C:\Users\VP_Server\Desktop\VickyLive\VP-Ai_V2.0.1"
$LogsDir = Join-Path $StudioDir "logs"
if (-not (Test-Path $LogsDir)) { New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null }
$LogFile = Join-Path $LogsDir "watchdog.log"

function Log-Watchdog($msg) {
    $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    $line = "[$timestamp] $msg"
    Add-Content -Path $LogFile -Value $line -Encoding UTF8
}

Log-Watchdog "Watchdog daemon active. Monitoring ports 3000 & 8188..."

while ($true) {
    # 1. Check Node Server (Port 3000)
    $nodeConn = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
    if (-not $nodeConn) {
        Log-Watchdog "[!] Port 3000 is down. Auto-reviving VP-Ai Studio Node Server..."
        $nodeRunner = Join-Path $StudioDir "scripts\run_node_server.bat"
        Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"$nodeRunner`"" -WorkingDirectory $StudioDir -WindowStyle Hidden
    }

    # 2. Check ComfyUI Backend (Port 8188)
    $comfyConn = Get-NetTCPConnection -LocalPort 8188 -State Listen -ErrorAction SilentlyContinue
    if (-not $comfyConn) {
        Log-Watchdog "[!] Port 8188 is down. Auto-reviving ComfyUI backend on RTX 3090..."
        $comfyRunner = Join-Path $StudioDir "scripts\run_comfyui.bat"
        Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"$comfyRunner`"" -WorkingDirectory $StudioDir -WindowStyle Hidden
    }

    Start-Sleep -Seconds 15
}
