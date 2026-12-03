' VP-Ai Studio v2.0.1 - Invisible Background Runner for Windows Startup
Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "C:\Users\VP_Server\Desktop\VickyLive\VP-Ai_V2.0.1"
' 1. Start Services
strStart = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""C:\Users\VP_Server\Desktop\VickyLive\VP-Ai_V2.0.1\scripts\start_services.ps1"" -OpenBrowser 0"
WshShell.Run strStart, 0, True

' 2. Launch Background Watchdog Liveness Daemon
strWatchdog = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""C:\Users\VP_Server\Desktop\VickyLive\VP-Ai_V2.0.1\scripts\watchdog.ps1"""
WshShell.Run strWatchdog, 0, False

Set WshShell = Nothing
