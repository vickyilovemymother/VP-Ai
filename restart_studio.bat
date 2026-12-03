@echo off
title VP-Ai Studio v2.0.1 - Restart
cls
powershell.exe -ExecutionPolicy Bypass -File "%~dp0scripts\restart_services.ps1"
pause
