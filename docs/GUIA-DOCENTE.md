# Guía docente y de uso seguro

DART ECG Simulator es una herramienta de **formación y demostración**. No es un dispositivo médico, no está validado clínicamente y no sustituye atención clínica, protocolos institucionales, evaluación profesional ni la práctica con equipamiento certificado. No usa datos reales de pacientes; las ondas y valores son simulados.

## Preparación de una sesión

1. Define un objetivo observable: reconocer un ritmo, comunicar hallazgos, coordinar un equipo o practicar una secuencia de decisiones. No evalúes competencia clínica solo con este simulador.
2. Explica al grupo que las derivaciones son una vista educativa generada desde el mismo ritmo, que los medicamentos son demostraciones y que los valores de RCP son simulados. No introduzcas datos identificables de pacientes.
3. Selecciona un caso desde **Scenarios** o un ritmo desde **Rhythm Keypad**. Usa **Previous / Next** para avanzar y **Reset** para repetir. Si se necesita una pausa, usa **Stop**; **Resume** reanuda.
4. Ofrece opciones de acceso: teclado, controles táctiles, ocultar paneles y pantalla ampliada. Si el navegador no permite pantalla completa, el botón ofrece una vista ampliada alternativa. Respeta las preferencias de movimiento reducido.
5. Evita dar por validada una intervención: los botones AED y Pacer son demostrativos y no representan un algoritmo clínico completo. Para evaluación clínica utiliza protocolos vigentes y equipamiento homologado.

## Laboratorio clínico y práctica del estudiante

- Abre **Laboratorio clínico** desde la navegación o el monitor. Los 80 sonidos son síntesis local, no grabaciones de pacientes ni dispositivos comerciales. Usa volumen bajo y comprueba que el navegador permita reproducción; también hay controles nativos y descarga WAV. No evalúes audición clínica ni competencia diagnóstica con una síntesis.
- Revisa los seis grupos: cardíacos (35), pulmonares (19), abdominales/intestionales (7), vasculares (5), presión arterial/Korotkoff (7) y monitor/RCP (7). En cada ficha distingue significado, localización, momento, pista clínica y fuentes. El silencio es intencional en ausencia de murmullo, tórax silencioso, ausencia intestinal y Korotkoff V; la resonancia vocal se representa mediante formantes sintéticos, no voz real.
- Para una sesión de 15–20 minutos: escucha un hallazgo sin leer el nombre, pide al estudiante que describa localización y momento, revela la ficha y contrasta con la fuente, luego repite con un hallazgo similar. Las maniobras disponibles (Valsalva, sentadilla, inspiración y prensión manual) son solo demostraciones acústicas.
- Selecciona entre 16 casos ficticios de adultos, incluidos 7 marcados como poco frecuentes: miocardiopatía hipertrófica obstructiva, coartación, ductus arterioso persistente, fibrosis pulmonar idiopática, pericarditis constrictiva, neumonitis por hipersensibilidad y valvulitis reumática (Carey Coombs). Aplica el caso al monitor y discute la relación entre valores, hallazgos y limitaciones. Las cifras no provienen de pacientes.
- La práctica tiene 10 preguntas con explicación y fuentes al responder; el resultado no certifica competencia. Puedes cambiar ES/EN sin reiniciar la práctica. Consulta la [guía bilingüe de sonidos y fuentes](SONIDOS-CLINICOS.md) para referencias y ejemplos numéricos.

## Debriefing breve (10–15 minutos)

- **Reacciones:** ¿qué observaste y qué te sorprendió? Permite una respuesta sin juicios.
- **Descripción:** reconstruye el caso con datos observables y evita atribuir intenciones.
- **Análisis:** pregunta qué hipótesis guiaron las decisiones y qué señales se usaron; contrasta con los objetivos y con el protocolo institucional vigente.
- **Resumen:** acuerda una o dos acciones concretas para repetir; practica de nuevo y compara el progreso, no solo el resultado final.

La estructura está orientada a objetivos de aprendizaje y debriefing, no a certificar competencias. Para comunicación de equipo, practica mensajes claros (SBAR), confirmación con lectura de vuelta y delegación explícita. Para retención, combina práctica breve, repetición distribuida y retroalimentación; ofrece instrucciones en texto y de forma verbal cuando sea posible.

## Seguridad y privacidad

| Modo | Qué ofrece | Qué no ofrece |
| --- | --- | --- |
| `standalone.html` (`file://`) | Sin instalación ni conexión; CSS y JavaScript incluidos; archivos multimedia locales | No es un servidor ni HTTPS; las funciones del navegador pueden variar |
| HTTPS localhost | EC P-256, SAN `localhost`, `127.0.0.1` y `::1`; CA local generada al arrancar | No es una CA pública; el navegador puede advertir hasta que importes su certificado público |
| HTTPS LAN | Incluye IP de la red con `--lan` o `--ip`; cifrado entre equipos | Cada equipo debe confiar en la CA pública local si corresponde; no lo expongas a Internet |
| HTTPS público | Para Internet, usa un certificado público de confianza de tu proveedor o GitHub Pages si está habilitado | Este proyecto no genera ni distribuye certificados públicos de confianza |

### HTTPS local: Windows, macOS y Linux

1. Instala Node.js 20.11 o superior si quieres un servidor local. El HTML autónomo no necesita Node.js.
2. Ejecuta `npm start` o el lanzador portátil correspondiente. Abre `https://localhost:3000/`.
3. Para obtener el candado, `npm start` ofrece instalar la CA en una terminal interactiva y muestra la huella SHA-256; pulsa **S** o Enter solo si la reconoces. También puedes ejecutar `npm run trust` una vez (o `Confiar-CA-Windows.bat` en el ZIP), y `npm run trust:check` solo comprueba. Cierra todas las ventanas de Chrome/Edge/Safari y vuelve a abrir HTTPS. Instala **solo** la CA pública: Windows usa `CurrentUser\Root` y puede pedir confirmación de seguridad; macOS usa el llavero del usuario; Linux usa NSS si `certutil` está instalado. Firefox puede requerir importación manual de `.tls/localhost-ca.pem`. No ignores la advertencia del navegador ni importes `localhost-ca-key.pem` o `localhost-key.pem`. Las claves privadas se generan localmente y quedan fuera de Git y del ZIP.
4. Para usar la misma red local: `npm start -- --lan`. Usa `--ip 192.168.1.25` o `--dns aula.ejemplo.local` si necesitas nombres o direcciones adicionales; añade el nombre al DNS/hosts del dispositivo si corresponde. No expongas el servidor a Internet con la CA local.
5. `npm start -- --cert-info` muestra metadatos; `--cert-renew` renueva el certificado del servidor manteniendo la CA; `--renew-ca` reemplaza la CA y requiere volver a confiar en ella. `npm start -- --trust` instala/verifica la CA y arranca HTTPS; `--no-trust` omite la oferta interactiva y no elimina advertencias. `--http` está disponible solo para pruebas o vistas previas locales y no cifra ni redirige el tráfico. Sin `--http`, el mismo puerto 3000 redirige HTTP local a HTTPS; si ves `No seguro`, cierra cualquier servidor HTTP anterior que ocupe el puerto y comprueba la CA con `npm run trust:check`. No continúes desde la advertencia del navegador.

Los archivos multimedia se abren desde el dispositivo y no se suben. No guardes información personal ni de pacientes en el simulador, en capturas de pantalla, en el ZIP ni en un issue público. Si usas un navegador compartido, cierra la sesión y elimina archivos locales según la política de tu institución.

## Referencias de formación (no validación clínica del simulador)

- [INACSL — Healthcare Simulation Standards of Best Practice](https://www.inacsl.org/healthcare-simulation-standards): diseño, facilitación, debriefing y evaluación de simulación.
- [AHA — CPR & ECC Guidelines](https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines): referencia clínica vigente para formación; no afirma que el simulador implemente o valide sus algoritmos.
- [PEARLS — Eppich y Cheng, 2015](https://doi.org/10.1097/SIH.0000000000000072): marco de debriefing con autoevaluación, discusión focalizada y retroalimentación dirigida.
- [AHRQ — TeamSTEPPS](https://www.ahrq.gov/teamstepps-program/index.html): comunicación, trabajo en equipo y seguridad del paciente.
- [Dunlosky et al. — Improving Students’ Learning With Effective Learning Techniques](https://doi.org/10.1177/1529100612453266): práctica y repetición distribuida.
- [CAST — Universal Design for Learning Guidelines 3.0](https://udlguidelines.cast.org/): alternativas de representación, acción y participación.
