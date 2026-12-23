@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22 or 24 to run this preview.
  pause
  exit /b 1
)
if not exist "preview-dist\index.html" (
  echo Preview missing. Install dependencies and run npm run preview first.
  pause
  exit /b 1
)
set "SONIC_PREVIEW_BIND=127.0.0.1"
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:3000/"
node preview.mjs
pause
