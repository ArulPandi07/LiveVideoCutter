@echo off
title LiveVideoCutter - Server & Public HTTPS Tunnel
cd /d "%~dp0"

echo Starting LiveVideoCutter Studio on http://localhost:5106 ...
start "LiveVideoCutter Server" cmd /k "dotnet run --no-build --launch-profile http"

timeout /t 4 /nobreak >nul

echo Starting Cloudflare Public HTTPS Tunnel...
echo Look for the https://*.trycloudflare.com URL below and keep this window open!
"C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://localhost:5106
pause
