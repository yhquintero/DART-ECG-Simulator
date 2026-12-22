@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20.11 o superior es necesario para HTTPS. Puedes abrir standalone.html sin instalar nada.
  pause
  exit /b 1
)
echo Al iniciar se ofrecera instalar la CA local para HTTPS. Acepta solo si reconoces su huella SHA-256; si no aparece, ejecuta Confiar-CA-Windows.bat.
node tools/server.js %*
if errorlevel 1 pause
endlocal
