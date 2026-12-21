# DART ECG Simulator

Simulador educativo de ECG, ritmos cardíacos y RCP. Es un sitio estático: no necesita backend, base de datos, fuentes externas ni conexión para ejecutar las ondas una vez descargado. **No es un dispositivo médico ni sustituye atención clínica.**

## Verlo en el móvil

- **GitHub Pages:** una vez activado en el repositorio, abre `https://yhquintero.github.io/DART-ECG-Simulator/` en Safari, Chrome, Firefox u otro navegador móvil. No abras `index.html` desde la vista de archivos de GitHub: esa página muestra el código, no ejecuta el simulador.
- **Un solo archivo:** si solo puedes transferir un HTML, descarga [`standalone.html`](standalone.html) y ábrelo en el navegador. Incluye el CSS y el JavaScript; no necesita la carpeta `css` ni `js`. En algunos gestores de archivos móviles puede ser necesario elegir **Abrir con → navegador** o subir el archivo a un servidor estático.
- **Proyecto completo:** si usas `index.html`, conserva `css/style.css` y `js/app.js` en las mismas carpetas. Sirve el proyecto por HTTP/HTTPS; no compartas únicamente el HTML si usas esta versión. Si antes solo veías texto, recarga después de abrir la URL correcta y comprueba que JavaScript esté habilitado.

## Ejecutar localmente

No hace falta instalar dependencias para usar el simulador. Con Python 3:

```bash
python3 -m http.server 3000 --bind 0.0.0.0
```

O con Node.js 20.11 o superior:

```bash
npm start
```

Abre `http://localhost:3000` en tu ordenador, o `http://IP-DE-TU-ORDENADOR:3000` desde el móvil si ambos están en la misma red y el firewall permite el puerto. Si publicas en un subdirectorio (por ejemplo GitHub Pages), las rutas son relativas y no necesitan cambiarse.

## Desarrollo y pruebas

```bash
npm ci
npm run build   # regenera standalone.html después de cambiar HTML, CSS o JS
npm test        # comprueba ES5, sincronización y navegación/interacciones en Chromium
```

Las pruebas emulan móvil, tableta y escritorio, comprueban el contenido real del canvas, los archivos CSS/JS y sus tipos MIME, y prueban también un despliegue bajo `/DART-ECG-Simulator/`. El navegador de pruebas se instala desde npm; no se necesita descargar un navegador aparte. El simulador en sí no necesita npm ni dependencias.

## Publicar en GitHub Pages

En [Settings → Pages](https://github.com/yhquintero/DART-ECG-Simulator/settings/pages) → **Build and deployment**, selecciona **GitHub Actions**. El flujo incluido verifica y publica los archivos estáticos al hacer push a `main` o a la rama de trabajo actual (`arena/e21b7d84-dart-ecg-simulator`). Si Pages aún no está habilitado, el flujo termina la verificación y omite la publicación con un aviso; después de habilitarlo, vuelve a ejecutar el flujo. También puede ejecutarse manualmente desde **Actions** cuando el flujo esté disponible en la rama predeterminada. Si el entorno `github-pages` tiene restricciones de ramas, autoriza la rama correspondiente en la configuración del repositorio. La activación inicial requiere permisos de administración y Pages en GitHub.

El código del navegador usa JavaScript clásico compatible con ES5 y Canvas 2D, con alternativas para pantallas pequeñas, alta densidad de píxeles, pantallas completas no disponibles y navegación por teclado. No se puede garantizar cada versión histórica de cada navegador; para las ondas se requiere JavaScript y soporte de Canvas.
