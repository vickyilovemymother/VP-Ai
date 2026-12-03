@echo off
title VP-Ai Studio v2.0.1 Launcher
cls
echo ========================================================
echo   Launching VP-Ai Studio v2.0.1 with RTX 3090 GPU...
echo ========================================================
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start_services.ps1" -OpenBrowser 1
pause
