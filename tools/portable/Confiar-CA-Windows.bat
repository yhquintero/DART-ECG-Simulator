@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20.11 o superior es necesario para generar e instalar la CA local.
  pause
  exit /b 1
)
echo Windows puede pedir confirmacion de seguridad. Acepta solo si reconoces la CA local y su huella SHA-256.
node tools/trust.js
if errorlevel 1 (
  echo No se pudo instalar la CA automaticamente. Importa solo .tls\localhost-ca.cer en el almacen de confianza del usuario.
  pause
  exit /b 1
)
echo Cierra todas las ventanas de Chrome o Edge y vuelve a abrir https://localhost:3000/ despues de ejecutar Iniciar-Windows.bat.
pause
endlocal
