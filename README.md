<p align="center"><img src="assets/brand-mark.svg" width="88" height="88" alt="DART ECG Simulator" /></p>

<h1 align="center">DART ECG Simulator</h1>
<p align="center"><strong>Simulación que conecta.</strong> ECG, RCP y escenarios interactivos para la formación.</p>
<p align="center">Estático · Offline · Canvas 2D · HTTPS local EC P-256 · ES / EN</p>

<p align="center">
  <a href="https://github.com/yhquintero/DART-ECG-Simulator/actions/workflows/pages.yml"><img src="https://github.com/yhquintero/DART-ECG-Simulator/actions/workflows/pages.yml/badge.svg" alt="Estado del flujo de GitHub Pages" /></a>
  <a href="https://github.com/yhquintero/DART-ECG-Simulator"><img src="https://img.shields.io/badge/ECG-09%20ritmos-0f766e?style=flat-square" alt="9 ritmos" /></a>
  <a href="standalone.html"><img src="https://img.shields.io/badge/offline-un%20solo%20archivo-334155?style=flat-square" alt="Offline en un solo archivo" /></a>
  <a href="docs/GUIA-DOCENTE.md"><img src="https://img.shields.io/badge/uso-educativo-6d5bd0?style=flat-square" alt="Uso educativo" /></a>
</p>

<p align="center"><strong>Español</strong> · <a href="README.en.md">English</a> · <a href="#vistas-previas">Vistas previas</a> · <a href="#inicio-rápido">Inicio rápido</a> · <a href="docs/GUIA-DOCENTE.md">Guía docente</a> · <a href="https://github.com/yhquintero/DART-ECG-Simulator/issues">Issues</a></p>

<p align="center"><img src="assets/social-preview.png" width="100%" alt="DART ECG Simulator: simulación que conecta, monitor educativo con ondas cian y violetas" /></p>

> [!IMPORTANT]
> **Solo formación.** No es un dispositivo médico, no está validado clínicamente y no sustituye atención clínica ni protocolos institucionales. No usa datos reales de pacientes. La vista de 12 derivaciones se genera desde el mismo ritmo; no son derivaciones independientes ni un ECG diagnóstico.

## Vistas previas

<table>
<tr>
<td align="center" width="74%"><a href="assets/desktop.png"><img src="assets/desktop.png" width="100%" alt="Vista de escritorio: presentación y monitor ECG completo" /></a><br /><strong>Escritorio</strong> · presentación y monitor completo</td>
<td align="center" width="26%"><a href="assets/mobile.png"><img src="assets/mobile.png" width="210" alt="Vista móvil: monitor y controles táctiles" /></a><br /><strong>Móvil</strong> · monitor y controles</td>
</tr>
</table>

Las capturas corresponden a la aplicación real; la imagen de portada es una ilustración vectorial del proyecto. No incluyen datos de pacientes ni imágenes externas.

## Qué incluye

| Área | Funcionalidad |
| --- | --- |
| ECG y signos vitales | 9 ritmos; ondas de ECG, presión arterial, SpO₂ y CO₂; valores simulados y vista educativa de 12 derivaciones |
| Escenarios | Casos predefinidos y avance manual; selección instantánea desde el teclado de ritmos |
| Laboratorio clínico | 80 sonidos sintéticos bilingües en 6 categorías, significados, localización, momento, pistas y fuentes; 16 casos ficticios de adultos (7 poco frecuentes) y 10 preguntas con retroalimentación; reproducción y descarga WAV local. [Guía de sonidos](docs/SONIDOS-CLINICOS.md) |
| RCP / CPR | Activación del modo RCP, compresiones con botón o barra espaciadora y métricas simuladas |
| AED y Pacer | Análisis, carga, descarga y energía seleccionada; frecuencia y amplitud del marcapasos |
| Medios y accesibilidad | Imágenes, audio y vídeo locales; controles táctiles y teclado; alta densidad de píxeles y alternativa cuando no hay pantalla completa |
| Privacidad | Sin backend, cuentas, telemetría, fuentes externas ni datos de pacientes; funciona sin conexión una vez descargado |

## Inicio rápido

### Opción 1 — Un solo archivo (sin instalar nada)

1. Abre [`standalone.html`](standalone.html) en GitHub y usa **Download raw file** para descargarlo, o descarga el archivo desde tu copia del proyecto.
2. Ábrelo en un navegador actualizado. Incluye CSS y JavaScript: no necesita `css/`, `js/`, npm ni conexión.
3. En móviles, si el gestor muestra texto, elige **Abrir con → navegador**. No abras `index.html` en la vista de archivos de GitHub: muestra código, no ejecuta el simulador.

### Opción 2 — HTTPS local (Node.js 20.11+)

```bash
npm start
```

Abre **https://localhost:3000/**. El servidor crea una CA local y un certificado EC P-256 con SAN `localhost`, `127.0.0.1` y `::1`. Si escribes `http://localhost:3000/standalone.html`, el servidor redirige al mismo puerto por HTTPS; no uses `--http` para la sesión normal. En una terminal interactiva, `npm start` ofrece instalar la CA pública y muestra su huella SHA-256: pulsa **S** o Enter solo si la reconoces. Si no hay terminal interactiva, o prefieres hacerlo por separado, ejecuta una vez:

```bash
npm run trust
```

En Windows puedes usar `Confiar-CA-Windows.bat` en el ZIP. El comando instala y verifica **solo el certificado público** en el almacén del usuario (Windows: `CurrentUser\Root`; macOS: llavero de inicio de sesión; Linux: NSS si `certutil` está instalado). Windows puede mostrar un aviso de seguridad: acepta solo si reconoces esta CA local y su huella SHA-256. Cierra todas las ventanas de Chrome/Edge/Safari y vuelve a abrir HTTPS. Firefox puede requerir importación manual de `.tls/localhost-ca.pem`. No pulses «Avanzado / Continuar» ni ignores la advertencia: una CA local no puede ser de confianza pública en todos los equipos. `npm run trust:check` comprueba la instalación sin modificarla. Las claves privadas nunca se incluyen en Git ni en el paquete portátil.

```bash
npm start -- --lan                        # añade las IP locales al certificado
npm start -- --ip 192.168.1.25            # añade una IP específica
npm start -- --dns aula.ejemplo.local     # añade un nombre DNS local
npm start -- --cert-info                  # muestra la CA y el certificado
npm start -- --cert-renew                 # renueva el certificado del servidor
npm start -- --trust                      # instala/verifica la CA pública y arranca HTTPS
npm start -- --no-trust                   # omite la oferta interactiva; no elimina el aviso
npm start -- --http                       # solo pruebas/vista previa; sin cifrado ni redirección
```

Para LAN, abre `https://IP-DE-TU-ORDENADOR:3000/` desde otro dispositivo de la misma red y permite el puerto en el firewall. Para Internet se requiere HTTPS público con un certificado de confianza; nunca publiques la clave privada de la CA ni la del servidor. Consulta la [guía docente](docs/GUIA-DOCENTE.md) para distinguir `file://`, localhost, LAN y HTTPS público.

### Opción 3 — Proyecto estático

Conserva `index.html`, `css/`, `js/` y `assets/` si usas el proyecto completo. Puedes servirlo con Python 3 si solo necesitas HTTP de prueba:

```bash
python3 -m http.server 3000 --bind 0.0.0.0
```

## Desarrollo y pruebas

```bash
npm ci
npm run build     # regenera standalone.html
npm test          # ES5, seguridad, ZIP y navegador real
npm run previews  # regenera las capturas y la imagen social
npm run export    # genera el ZIP portátil y SHA-256
```

Tras `npm run trust`, `npm run test:trust-browser` verifica Chrome/Edge sin ignorar errores TLS; en Linux/macOS se activa con `DART_TEST_TRUSTED_CA=1` y requiere un navegador compatible con el almacén usado.

Las pruebas cubren 320/390/768/1280 px, alta densidad de píxeles, interacciones, Canvas, rutas bajo `/DART-ECG-Simulator/`, `file://`, HTTPS, el paquete portable y el laboratorio: catálogo bilingüe, reproducción real, descarga WAV, maniobras, casos y práctica. En Linux se usa el Chromium incluido; en Windows usa Chrome/Edge instalado o define `CHROMIUM_EXECUTABLE`. No se garantiza cada versión histórica de cada navegador; las ondas requieren JavaScript y Canvas 2D.

El exportador genera `dart-ecg-simulator.zip` y `dart-ecg-simulator.zip.sha256` en la raíz (ignorados por Git), además de una carpeta portátil y copias en `dist/`. El ZIP no necesita dependencias de npm; el HTTPS opcional requiere solo Node.js 20.11+. Incluye `Confiar-CA-Windows.bat` y `npm run trust`. No se incluyen claves privadas, `.git` ni `node_modules`.

## Publicar en GitHub Pages

El flujo intenta habilitar Pages con GitHub Actions, exigir HTTPS y publicar los archivos estáticos desde `main`. La rama de trabajo y los PR se verifican sin publicar. Si la integración no tiene permisos de administración, habilítalo en [Settings → Pages](https://github.com/yhquintero/DART-ECG-Simulator/settings/pages) → **Build and deployment → GitHub Actions** y vuelve a ejecutar el flujo desde `main`. La URL prevista es `https://yhquintero.github.io/DART-ECG-Simulator/`; solo se considera publicada cuando GitHub devuelve un despliegue correcto. Las rutas son relativas y funcionan bajo un subdirectorio.

El entorno histórico `github-pages` tenía una política de ramas que bloqueaba `main` (`None`); el flujo usa `github-pages-production` para no quedar bloqueado por esa política. Si prefieres el entorno estándar, autoriza `main` en [Settings → Environments](https://github.com/yhquintero/DART-ECG-Simulator/settings/environments). El flujo también intenta actualizar la descripción, los temas y la URL del repositorio; si el token no tiene permiso, no se afirma que se hayan cambiado. Un administrador puede editarlos en **About** del repositorio.

## Referencias de presentación

Se compararon [Reportes_Nomina](https://github.com/yhquintero/Reportes_Nomina) e [inventario / NovaGest](https://github.com/yhquintero/inventario) como referencias de estructura: identidad visible, acceso rápido, navegación, capturas y documentación. DART conserva su identidad propia y no reutiliza datos, marca ni código de esos proyectos.

| Referencia | Lo que se tomó como criterio para DART |
| --- | --- |
| Reportes_Nomina | Nombre y propuesta claros, versión/tecnología visibles y énfasis en ejecución local |
| inventario / NovaGest | Marca centrada, navegación por secciones, enlaces multilingües, insignias y una portada visual amplia |
| DART ECG Simulator | Identidad propia, portada vectorial, capturas reales de escritorio y móvil, acceso directo al simulador y al HTML offline, documentación y aviso educativo visible |
