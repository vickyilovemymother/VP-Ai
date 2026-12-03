@echo off
cd /d "C:\Users\VP_Server\Desktop\VickyLive\VP-Ai_V2.0.1"
if not exist logs mkdir logs
:node_loop
echo [%date% %time%] Starting VP-Ai Studio Node Server... >> logs\server.log
if exist "dist\server.cjs" (
    node dist\server.cjs >> logs\server.log 2>&1
) else (
    npx tsx server.ts >> logs\server.log 2>&1
)
echo [%date% %time%] VP-Ai Studio Server exited (code: %errorlevel%). Auto-restarting in 3 seconds... >> logs\server.log
timeout /t 3 /nobreak >nul
goto node_loop
