# VP-Ai Studio v2.0.1 - Stop Services & Release GPU VRAM
$ErrorActionPreference = "SilentlyContinue"

Write-Host "=========================================="
Write-Host "Stopping VP-Ai Studio & ComfyUI Services..."
Write-Host "=========================================="

# 1. Stop VP-Ai Studio Server (Port 3000)
$studioConn = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($studioConn) {
    foreach ($conn in $studioConn) {
        $p = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
        if ($p) {
            Write-Host "[*] Stopping VP-Ai Studio Server (PID $($p.Id))..."
            Stop-Process -Id $p.Id -Force
        }
    }
} else {
    Write-Host "[-] VP-Ai Studio server is not running on port 3000."
}

# 2. Stop ComfyUI Backend (Port 8188)
$comfyConn = Get-NetTCPConnection -LocalPort 8188 -State Listen -ErrorAction SilentlyContinue
if ($comfyConn) {
    foreach ($conn in $comfyConn) {
        $p = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
        if ($p) {
            Write-Host "[*] Stopping ComfyUI Backend (PID $($p.Id))..."
            Stop-Process -Id $p.Id -Force
        }
    }
} else {
    Write-Host "[-] ComfyUI backend is not running on port 8188."
}

# Also cleanup any orphan python running ComfyUI
Get-CimInstance Win32_Process -Filter "Name LIKE '%python%'" | Where-Object { $_.CommandLine -like "*ComfyUI*main.py*" } | ForEach-Object {
    Write-Host "[*] Stopping ComfyUI Python process (PID $($_.ProcessId))..."
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
}

# Stop background cmd runners
Get-CimInstance Win32_Process -Filter "Name LIKE '%cmd.exe%'" | Where-Object { 
    $_.CommandLine -like "*run_node_server.bat*" -or $_.CommandLine -like "*run_comfyui.bat*" 
} | ForEach-Object {
    Write-Host "[*] Stopping batch runner process (PID $($_.ProcessId))..."
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
}

# Stop background watchdog daemon
Get-CimInstance Win32_Process -Filter "Name LIKE '%powershell%'" | Where-Object { 
    $_.CommandLine -like "*watchdog.ps1*" 
} | ForEach-Object {
    Write-Host "[*] Stopping Watchdog daemon (PID $($_.ProcessId))..."
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
}

Write-Host "=========================================="
Write-Host "[OK] All services stopped. RTX 3090 GPU VRAM released!"
Write-Host "=========================================="
