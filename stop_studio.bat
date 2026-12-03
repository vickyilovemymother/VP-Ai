@echo off
title VP-Ai Studio v2.0.1 - Stop Services
cls
powershell.exe -ExecutionPolicy Bypass -File "%~dp0scripts\stop_services.ps1"
echo.
pause
