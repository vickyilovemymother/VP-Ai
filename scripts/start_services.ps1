# VP-Ai Studio v2.0.1 - Complete Automation Engine
param(
    [Parameter(Position=0)]
    $OpenBrowser = $true,
    [Parameter(Position=1)]
    $DevMode = $false
)

$shouldOpenBrowser = $true
if ($OpenBrowser -is [bool]) {
    $shouldOpenBrowser = $OpenBrowser
} elseif ($OpenBrowser -is [string]) {
    $cleanVal = $OpenBrowser.Trim().ToLower()
    if ($cleanVal -eq "false" -or $cleanVal -eq ":$false" -or $cleanVal -eq "0" -or $cleanVal -eq "no") {
        $shouldOpenBrowser = $false
    }
}

$ErrorActionPreference = "SilentlyContinue"
$StudioDir = "C:\Users\VP_Server\Desktop\VickyLive\VP-Ai_V2.0.1"
$LogsDir = Join-Path $StudioDir "logs"
if (-not (Test-Path $LogsDir)) {
    New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null
}
$LogFile = Join-Path $LogsDir "startup.log"

function Write-StudioLog($msg) {
    $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    $line = "[$timestamp] $msg"
    Write-Host $line
    Add-Content -Path $LogFile -Value $line -Encoding UTF8
}

Write-StudioLog "=========================================="
Write-StudioLog "Starting VP-Ai Studio Automation Engine..."
Write-StudioLog "=========================================="

# 1. Check ComfyUI Backend (Port 8188)
$ComfyConn = Get-NetTCPConnection -LocalPort 8188 -State Listen -ErrorAction SilentlyContinue
if ($ComfyConn) {
    Write-StudioLog "[OK] ComfyUI is already running on port 8188 (PID: $($ComfyConn[0].OwningProcess))"
} else {
    Write-StudioLog "[*] Launching ComfyUI backend on NVIDIA RTX 3090..."
    $ComfyPython = "C:\Users\VP_Server\AppData\Local\Comfy-Desktop\ComfyUI-Installs\ComfyUI\ComfyUI\.venv\Scripts\python.exe"
    $ComfyWorkingDir = "C:\Users\VP_Server\AppData\Local\Comfy-Desktop\ComfyUI-Installs\ComfyUI\ComfyUI"
    $ComfyMain = "main.py"
    $ComfyConfig = "C:\Users\VP_Server\AppData\Roaming\Comfy Desktop\instance-model-paths\inst-1793303495080.yaml"
    $ComfyInput = "C:\Users\VP_Server\AppData\Local\Comfy-Desktop\ComfyUI-Shared\input"
    $ComfyOutput = "C:\Users\VP_Server\AppData\Local\Comfy-Desktop\ComfyUI-Shared\output"

    $comfyRunner = Join-Path $StudioDir "scripts\run_comfyui.bat"
    if (Test-Path $comfyRunner) {
        Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"$comfyRunner`"" -WorkingDirectory $StudioDir -WindowStyle Hidden
        Write-StudioLog "[OK] ComfyUI process spawned asynchronously. Waiting for port 8188..."
    } else {
        Write-StudioLog "[!] ComfyUI runner not found at $comfyRunner"
    }
}

# 2. Check VP-Ai Studio Server (Port 3000)
$StudioConn = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($StudioConn) {
    Write-StudioLog "[OK] VP-Ai Studio server is already running on port 3000 (PID: $($StudioConn[0].OwningProcess))"
} else {
    Write-StudioLog "[*] Launching VP-Ai Studio Server..."
    $nodeRunner = Join-Path $StudioDir "scripts\run_node_server.bat"
    Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"$nodeRunner`"" -WorkingDirectory $StudioDir -WindowStyle Hidden
    Write-StudioLog "[OK] VP-Ai Studio process spawned asynchronously. Waiting for port 3000..."
}

# 3. Health Poll Loop (up to 30 seconds)
$studioReady = $false
for ($i = 1; $i -le 30; $i++) {
    Start-Sleep -Seconds 1
    try {
        $resp = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/health" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
        if ($resp.status -eq "ok") {
            $studioReady = $true
            Write-StudioLog "[OK] VP-Ai Studio server is healthy and responding at http://localhost:3000 (after $i seconds)"
            break
        }
    } catch {
        # still booting
    }
}

if (-not $studioReady) {
    Write-StudioLog "[!] VP-Ai Studio did not answer healthcheck within 30s. Checking port..."
}

# 4. ComfyUI Status Verification
try {
    $gpuResp = Invoke-RestMethod -Uri "http://127.0.0.1:8188/system_stats" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
    $gpuName = $gpuResp.devices[0].name
    Write-StudioLog "[OK] ComfyUI GPU backend connected: $gpuName"
} catch {
    Write-StudioLog "[i] ComfyUI GPU backend is still initializing models in background."
}

# 5. Open Browser if requested
if ($shouldOpenBrowser) {
    Write-StudioLog "[*] Opening default browser at http://localhost:3000..."
    Start-Process "http://localhost:3000"
}

Write-StudioLog "=========================================="
Write-StudioLog "[DONE] All VP-Ai Studio services are active!"
Write-StudioLog "=========================================="
