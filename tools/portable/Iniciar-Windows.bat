@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20.11 o superior es necesario para HTTPS. Puedes abrir standalone.html sin instalar nada.
  pause
  exit /b 1
)
node tools/server.js %*
if errorlevel 1 pause
endlocal
