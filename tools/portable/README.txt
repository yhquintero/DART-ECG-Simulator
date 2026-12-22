DART ECG SIMULATOR — PAQUETE PORTÁTIL / PORTABLE PACKAGE
=========================================================

ESPAÑOL
1. Sin instalar nada: abre standalone.html en un navegador actualizado. Incluye CSS y JavaScript; no necesita Internet ni una carpeta adicional.
2. HTTPS local (opcional): instala Node.js 20.11 o superior; en Windows ejecuta Iniciar-Windows.bat, en Linux/macOS ejecuta ./Iniciar-Linux-macOS.sh. Abre https://localhost:3000/. HTTP local redirige al mismo puerto por HTTPS; no uses --http para la sesión normal.
3. El servidor crea una CA y una clave EC P-256 locales al arrancar. Para el candado, ejecuta Confiar-CA-Windows.bat (Windows) o npm run trust una vez y reinicia Chrome/Edge/Safari. Se instala solo la CA pública; Windows puede pedir confirmación de seguridad. Acepta solo si reconoces la CA local y su huella SHA-256. Firefox puede requerir importación manual de .tls/localhost-ca.pem. No compartas las claves privadas.
4. Para una red local usa --lan y visita https://IP-DE-TU-ORDENADOR:3000/ desde el móvil. La CA sigue siendo privada; importa su certificado público en el dispositivo si lo necesitas. Para Internet usa HTTPS público con un certificado de confianza; nunca publiques la clave privada de la CA ni la del servidor.
5. No hay backend, cuentas, telemetría ni datos de pacientes. Solo formación; no es un dispositivo médico ni sustituye atención clínica.
6. Laboratorio clínico: 80 sonidos sintéticos en 6 categorías, 16 casos ficticios de adultos y 10 preguntas con retroalimentación. Reproduce o descarga WAV sin conexión. Consulta docs/SONIDOS-CLINICOS.md para fuentes, ejemplos y límites.

ENGLISH
1. No install: open standalone.html in a current browser. CSS and JavaScript are embedded; it works offline.
2. Optional localhost HTTPS: install Node.js 20.11+; run Iniciar-Windows.bat on Windows or ./Iniciar-Linux-macOS.sh on Linux/macOS. Open https://localhost:3000/. Local HTTP redirects to HTTPS on the same port; do not use --http for normal sessions.
3. The server generates a local EC P-256 CA and keys. For the lock, run Confiar-CA-Windows.bat (Windows) or npm run trust once and restart Chrome/Edge/Safari. Only the public CA is installed; Windows may request security confirmation. Accept only if you recognize the local CA and its SHA-256 fingerprint. Firefox may require manual import of .tls/localhost-ca.pem. Never share private keys.
4. For LAN use --lan and https://YOUR-COMPUTER-IP:3000/. Trust the public CA on each device if needed. Public HTTPS requires a publicly trusted certificate; never publish private keys.
5. No backend, accounts, telemetry or patient data. Educational use only; not a medical device or a substitute for clinical care.
6. Clinical lab: 80 synthetic sounds in 6 categories, 16 fictional adult cases and 10 practice questions with feedback. Play or download WAV offline. See docs/SONIDOS-CLINICOS.md for sources, examples and limitations.
