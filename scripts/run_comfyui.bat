@echo off
cd /d "C:\Users\VP_Server\AppData\Local\Comfy-Desktop\ComfyUI-Installs\ComfyUI\ComfyUI"
if not exist "C:\Users\VP_Server\Desktop\VickyLive\VP-Ai_V2.0.1\logs" mkdir "C:\Users\VP_Server\Desktop\VickyLive\VP-Ai_V2.0.1\logs"
:comfy_loop
echo [%date% %time%] Starting ComfyUI GPU backend on RTX 3090... >> "C:\Users\VP_Server\Desktop\VickyLive\VP-Ai_V2.0.1\logs\comfyui.log"
"C:\Users\VP_Server\AppData\Local\Comfy-Desktop\ComfyUI-Installs\ComfyUI\ComfyUI\.venv\Scripts\python.exe" main.py --listen 127.0.0.1 --port 8188 --extra-model-paths-config "C:\Users\VP_Server\AppData\Roaming\Comfy Desktop\instance-model-paths\inst-1793303495080.yaml" --input-directory "C:\Users\VP_Server\AppData\Local\Comfy-Desktop\ComfyUI-Shared\input" --output-directory "C:\Users\VP_Server\AppData\Local\Comfy-Desktop\ComfyUI-Shared\output" >> "C:\Users\VP_Server\Desktop\VickyLive\VP-Ai_V2.0.1\logs\comfyui.log" 2>&1
echo [%date% %time%] ComfyUI exited (code: %errorlevel%). Auto-restarting in 5 seconds... >> "C:\Users\VP_Server\Desktop\VickyLive\VP-Ai_V2.0.1\logs\comfyui.log"
timeout /t 5 /nobreak >nul
goto comfy_loop
