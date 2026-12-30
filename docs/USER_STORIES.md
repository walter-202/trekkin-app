# trekkin-app — Historias de Usuario (Figura Oficial del Equipo)

## Estado de producto · V1.1 y entregas parciales de V2

Corte del 28 de diciembre de 2026. La siguiente tabla resume lo disponible en código. Los porcentajes de aceptación del equipo se conservan hasta la revisión en dispositivos. [Ficha de cada historia](hu/README.md) · [Instrucciones de prueba y alcance](CAMPO_V11.md) · [Evidencia de campo](VALIDACION_CAMPO.md).

| Historia | Disponible ahora | Qué falta para cerrarla |
| --- | --- | --- |
| HU-01 · Registro | Alta, validación de campos y retorno al acceso | Revisión de teclado y errores en ambos sistemas |
| HU-02 · Cuenta | Sesión, perfil y contraseña | Confirmar persistencia y recuperación en los dispositivos |
| HU-03 · Exploración | Fichas, mapa, esfuerzo, equipo y reporte de datos incorrectos | Aplicar reglas en destino y verificar rutas con y sin altitud |
| HU-04 · Descargas | Paquete GPX y PMTiles, visor, perfil y equipo local | Verificar integridad y arranque en frío en teléfonos |
| HU-05 · Enlaces | Compartir ruta publicada y volver tras autenticación | Probar el receptor y el menú nativo de compartir |
| HU-06 · Recorrer | Guía GPS, alerta de desvío con margen, pausas e historial con periodos | Contrastar medidas y avisos accesibles en campo |
| HU-07 · Planificar | Importación con altitudes, editor y control de versiones de borradores | Validar pérdida de red y reconexión en dos equipos físicos |
| HU-08 · Grabar | Grabación, recuperación, GPX y perfil con cortes en las pausas | Medir batería y continuidad en segundo plano con bloqueo |
| HU-09 · Compartir grabación | GPX privado exportable y enlace cuando la ruta asociada es pública | Verificar adjunto en apps externas de Android e iOS |
| HU-10 · Administración | Gestión de usuarios y roles, bitácora y bandeja de reportes de rutas | Revisar y desplegar permisos en la base nombrada |
| HU-11 · Certificar offline | Pruebas de arranque y navegación sin red en entorno controlado | Pendiente la certificación en campo de ambas plataformas |
| HU-12 · Fotografías | Fotos georreferenciadas locales, galería y recuperación | Prueba física de cámara, permisos, falta de espacio y reinicio |
| HU-13 · Filtros | Combinación de filtros y comparación de dos resultados | Validar con catálogo amplio y lectores de pantalla |

Las novedades de V2 son la comparación de dos rutas y una primera versión de estadísticas privadas. Las fechas que siguen conservan la evidencia de entregas anteriores. Los requisitos descartados en la planificación oficial se mantienen fuera del alcance de esta entrega.

## Integración de ocho ramas · 2026-12-29

La [matriz de integración por rama](INTEGRACION_RAMAS.md) registra los cambios desde `a42e467` y la evidencia de las HU-03 a HU-09 y HU-13. Se recuperaron la edición por punto, el diagnóstico GPS, la repetición de trazados, las condiciones del plan y el manejo de archivos y enlaces. Se conservan los porcentajes de aceptación hasta completar las pruebas en teléfonos. La edición de terreno y clima en producción requiere actualizar las reglas de Firestore.

## Interfaz web para iPhone · 2026-12-29

Revisión transversal sobre `2ac7d32`. Se conservan los porcentajes de aceptación. Las pruebas públicas se ejecutaron contra Expo Web en el puerto 3000. Los recorridos privados usaron una exportación web con Firebase Emulator Suite y cuentas ficticias. [Cómo repetir las pruebas](../scripts/qa/README.md).

| Historias | Evidencia de la revisión |
| --- | --- |
| HU-01, HU-02 | `auth_rotation.py` conserva correo, nombre y términos al girar, enfoca el primer error y permite salir como visitante. Se verificó el cambio de alias con una cuenta local. |
| HU-03, HU-05, HU-13 | `public_flow.py` revisa las pestañas a 320 × 568, el acceso contextual y la devolución del foco. Al elegir dos rutas se muestra el inicio de la comparación. En los cinco escenarios de `view_transitions.py` por motor, WebKit y Chromium conservaron la posición y el foco al volver. |
| HU-04, HU-11 | `offline_hu4.test.ts` distingue el avance del archivo del guardado final. El navegador abrió el mapa vectorial de Obrajes sin red y permitió seguir la ruta hasta marcar una visita. Se reconectó antes del guardado. |
| HU-06, HU-08, HU-09, HU-12 | `ActivityShell` unifica la navegación y `ActivityMap` espera el paquete local. `ActivityView` usa la misma regla al abrir una sesión ya cargada o restaurarla después. Al regresar a una grabación pausada a 320 px, se mostró Reanudar. Con GPS y cámara simulados se probaron parada con foto, resumen, historial, exportación y recuperación del GPX. |
| HU-07 | Los cuatro pasos se probaron con mapa en línea, errores por coordenada, recuperación del mapa al reconectar y reapertura del borrador. `field_features.py` verifica la importación sin mapa y los conflictos entre dos sesiones. |
| HU-10 | El reporte ficticio llegó a la bandeja local y se comprobó su cierre. Se verificaron los filtros, la protección de la cuenta propia y la cancelación de cambios de rol y bloqueo. |

En WebKit se necesitó recargar para reconocer el permiso de ubicación tras denegarlo. Durante la recarga se interrumpieron dos escuchas del emulador de Firestore. El mapa público pudo pasar al esquema sin mapa base. Falta verificar en un iPhone físico el teclado, VoiceOver, los permisos, la cámara y el funcionamiento con la pantalla bloqueada. Esta ronda web no certifica Expo Go ni una compilación nativa.

## Validación móvil de Obrajes · 2026-12-29

Se utilizó la base `529476d` con usuarios ficticios en Firebase Emulator Suite. El primer APK de QA se instaló en un emulador Android 11 x86_64. Se conservan los porcentajes de aceptación hasta la verificación en dispositivos físicos.

| Historia | Resultado observado |
| --- | --- |
| HU-04, HU-11 | Tras descargar el paquete se retiraron los reenvíos ADB. Con modo avión activo, wifi apagado y sin red predeterminada se cerró el proceso y se volvió a abrir. Descargas conservó el GPX y el mapa vectorial. Funcionaron zoom a 2×, desplazamiento y centrado. |
| HU-06, HU-08 | La actividad terminó con 26 puntos simulados. El GPX exportado contiene las ocho coordenadas de la prueba de bloqueo. Siete tienen marca de tiempo dentro de los 53,87 segundos entre las comprobaciones de pantalla apagada, incluidas las seis posiciones interiores. El servicio se detuvo al finalizar. |
| HU-12 | Se otorgaron permisos desde la interfaz del sistema y se confirmó una captura con la cámara virtual. El formulario conservó la parada y su foto. El GPX solo exporta el trazado. |
| HU-06, HU-08, HU-09 | Al reconectar, Firestore recibió el resumen y falló la subida del GPX. El SDK de Storage incorpora el archivo a un cuerpo multipart. React Native 0.88 rechaza un `Uint8Array` como parte de un `Blob`. El adaptador nativo entrega un `Blob` de texto UTF-8 y la web mantiene los bytes. Se conserva el control del tamaño recibido y el reintento local. |

**Comprobación tras la corrección.** Se actualizó el APK de QA conservando la sesión y la cola de reintentos. Solo cambió el paquete de JavaScript de la aplicación. Al abrir el historial, el mismo documento pasó de `failed` a `uploaded` con `isSynced=true`. El archivo privado en Storage local coincidió byte por byte con los 4.341 bytes exportados antes del ajuste. Dos sesiones nuevas de WebKit recuperaron los 26 puntos, sus elevaciones y sus tiempos. Al volver a exportar desde el navegador, solo cambió el formato de fecha y hora en la descripción. La foto sigue siendo local.

Para repetir el contraste de bloqueo utiliza [el procedimiento de QA](../scripts/qa/README.md) y el GPX exportado de la misma actividad. Las pruebas de WebKit con perfil de iPhone 14 verificaron la aplicación web en Linux. Quedan pendientes la ejecución nativa en iOS, las mediciones de campo con hardware real y la comprobación de las reglas en producción.

## Interfaz, movimiento y accesibilidad · 2026-12-28

Se revisaron los recorridos de las 23 vistas de producto desde la base `2118213`. La [prueba de transiciones](../scripts/qa/README.md#transiciones-y-foco-del-catálogo) mide cada vuelta mediante teclado.

| Alcance | Cambio y comprobación |
| --- | --- |
| HU-03, HU-13 | `ExploreView` conserva el catálogo mientras muestra el detalle. En Chromium el salto al volver a la última ruta pasó de 978 px a 0 px. Foto, título, dificultad y cabecera coinciden entre las dos vistas. Chromium y WebKit completaron cinco escenarios cada uno. Se recuperó el foco en los diez, con una diferencia máxima de 2 px en la lista compacta de WebKit. |
| HU-01, HU-02, HU-10 | `Field` relaciona cada error de validación con su campo. Se comprobó el foco en el primer error, además de registro, edición de perfil, contraseña y gestión de usuarios en emuladores. |
| HU-04, HU-05, HU-07, HU-11 | `Dialog` respeta la preferencia del sistema, `ProgressMeter` representa las cuatro etapas de planificación y el avance de descarga. Se probaron el borrador y su recuperación, el enlace compartido y el mapa sin conexión. |
| HU-06, HU-08, HU-09, HU-12 | Métricas ampliadas, diagnóstico GPS desplegable y controles de pausa, parada y finalización. Se adjuntó un archivo de prueba a una parada. Se exportó GPX sin red y se comprobó una subida a Storage local tras reconectar en Chromium y WebKit. |
| Transversal | `ActionSurface` comparte respuesta de pulsación, puntero y foco. `EmptyState` comparte la ilustración y la acción de recuperación en cinco vistas. Se probaron controles a 320, 390 y 1280 px y ocho diálogos usan la preferencia de movimiento. |

Se usaron cuentas ficticias, posiciones simuladas y emuladores locales. WebKit necesitó sondeo largo en la copia de QA. Se conservan los porcentajes de aceptación de cada historia hasta comprobar las aplicaciones en dispositivos y completar la revisión humana.

## Versión 1.0.1 · Android e iOS · 2026-12-28

- **HU-04 y HU-11.** El visor local de respaldo en `OfflineRouteMap.tsx` admite zoom, arrastre, lectura de coordenadas y centrado. Se verificaron 40 encuadres de cinco mapas PMTiles. `offlineFiles.web.ts` permite leer por bloques las descargas nuevas aunque WebKit impida leer Blob sin conexión. Se comprobó el mapa de Obrajes en WebKit con y sin WebGL.
- **HU-06 y HU-08.** `modules/trekkin-gps` añade un servicio Android de ubicación y una cola privada para equipos sin Google Play Services habilitados. `systemGps.ts` recupera los lotes por usuario y actividad. En iOS y Android con los servicios de Google se conserva Expo Location. Pruebas de recuperación, permisos, interrupción, cambio de cuenta, fallos de escritura y de acuse en `background_location.test.ts`.
- **HU-12 y permisos.** Se revisaron la configuración de cámara y las declaraciones generadas. Se añadió el acceso a Ajustes ante una denegación de ubicación. La prueba física de cámara, autonomía y GPS continúa pendiente en teléfonos.
- **Calidad.** TypeScript, las suites de `npm test` y 20 de 20 verificaciones de Expo Doctor pasaron. Perfil EAS `ios-simulator` para compilaciones de prueba. [Guía de iPhone](IPHONE.md) y [evidencia por plataforma](VALIDACION_NATIVA.md).

Se conservan los porcentajes formales de aceptación hasta completar las pruebas de dispositivo y la revisión del equipo.

## Revisión nativa · 2026-12-28

[Resultados y alcance por plataforma](VALIDACION_NATIVA.md) · [Reproducción en Android e iOS](../scripts/qa/README.md#android-e-ios)

| Historias | Corrección y evidencia |
| --- | --- |
| HU-03 | Al arrancar sin conexión, una caché de Firestore vacía se distingue de una respuesta en línea sin rutas publicadas. El catálogo permite reintentar o consultar Descargas. Se configuró `expo-splash-screen` con el icono de la app para Android e iOS. El detalle del catálogo comparte el visor con esquema y reintento de las actividades. |
| HU-04, HU-11 | El mapa local espera la lectura de los rangos y la cobertura antes de indicar disponibilidad. Se recuperan las rutas de archivo si cambia el contenedor de iOS y se comprueba el GPX publicado. Cinco mapas de prueba y tres fallos controlados en el documento WebView con puente simulado. En Android 11 se descargó Obrajes desde Storage local y se recuperó tras reiniciar sin red. El APK final recuperó en modo avión el fondo de calles y la ruta de Obrajes con el respaldo SVG. Esta vista estática usa hasta cuatro teselas PMTiles con el encuadre del GPX. El visor interactivo no se inició en WebView 83. |
| HU-06, HU-08 | Se ignoran lotes tras la pausa, se vuelve a comprobar el permiso permanente y se avisa cuando el acceso es aproximado. Pruebas de tarea, cola, SQLite, recuperación y GPX con adaptadores simulados. El proveedor de la imagen AOSP devolvió SERVICE_INVALID. Comprobado el reintento, pendiente GPS bajo bloqueo. |
| HU-12 | Recuperación del resultado pendiente de la cámara de Android vinculada a la cuenta y actividad. Reintento y acceso a Ajustes si se deniega el permiso. Pruebas en `checkpoint_photo.test.ts`. En el emulador Android se rechazó y se volvió a conceder la cámara desde la interfaz. Con posición simulada se tomó una foto, se adjuntó a Mirador y se guardó la parada. |
| Transversal | Explicaciones en español para ubicación en iOS. Se excluyen micrófono y superposición en Android y las solicitudes de micrófono y movimiento en iOS. Verificadores de APK, prebuild y grabación en `scripts/qa/`. |

Se mantienen los porcentajes formales de aceptación. La autonomía, la cámara física y la navegación en campo requieren evidencia de dispositivos y validación del equipo.

## Revisión de todas las pantallas · 2026-12-27

Inventario de vistas, criterios y resultados por historia (23 vistas) · [Pruebas web repetibles](../scripts/qa/README.md)

Las 13 historias se contrastaron con las 23 vistas de producto. El visor de la entrega de interfaz reúne 123 estados con 159 capturas actuales y 112 anteriores. Las pruebas usaron cuentas ficticias y emuladores locales. La cobertura de pantallas se registra por separado de la aceptación nativa y se conservan los porcentajes formales.

| Historias | Evidencia nueva |
| --- | --- |
| HU-01, HU-02, HU-10 | Alta con retorno al acceso, edición de perfil y clave, filtros de usuarios, bitácora, confirmación y reversión. |
| HU-03, HU-04, HU-05, HU-11, HU-13 | Catálogo y lista, filtros persistentes, enlaces estáticos, pausa y reanudación, cinco mapas descargados y reinicio sin red. |
| HU-06, HU-07, HU-08 | Visita manual, selector de GPX, KML y CSV, recuperación de borradores, reingreso a grabación, envío de un plan a revisión y esquema si falla el mapa. |
| HU-09, HU-12 | Enlace de ruta publicada, GPX desde el historial, reintento en Storage y fotos locales recuperadas tras recargar. |

## Validación de campo en entorno local · 2026-12-27

[Pruebas, resultados y límites](VALIDACION_CAMPO.md) · [Matriz GPS para Android e iOS](BACKGROUND_GPS.md) · [Prueba E2E de descarga y sincronización](../scripts/qa/field_flow.py)

| Historias | Resultado de la segunda revisión | Evidencia |
| --- | --- | --- |
| HU-04 y HU-11 | Cinco paquetes GPX y PMTiles abren al reiniciar Chromium sin red. El mapa móvil se probó con el puente simulado. Falta la matriz de campo. | 06–09, 16–25, 31–33 |
| HU-06 y HU-08 | Desde una descarga se puede iniciar, grabar y finalizar sin señal. La actividad llegó al emulador al reconectar. Las pausas separan los tramos. Se probó la tarea GPS con SQLite y señales simuladas. | 10–15, 26–30 y pruebas de segundo plano |
| HU-12 | El visor web permite capturar, cancelar o usar la galería. Tras recargar se conservaron las fotos locales y las coordenadas. | 01–05 |

Se mantienen los porcentajes formales de la matriz hasta contar con la validación física y la revisión del equipo.

## Primera revisión de interfaz y recorridos · 2026-12-27

[Recorridos actualizados y límites](AUDITORIA_E2E.md) · [Visor con 58 estados, 45 comparativas y 43 decisiones](trekkin_user_flow_diagrams_decisiones_e2e_hd_vector.html) · [Regresión pública reproducible](../scripts/qa/README.md)

| Historias | Evidencia añadida en la rama work |
| --- | --- |
| HU-01, HU-02, HU-13 | Alta, acceso, validación, conservación de filtros, edición de perfil y cambio de contraseña con reversión. Capturas 04–10, 14–17, 46–48 y 58. |
| HU-03, HU-04, HU-05 | Búsqueda y recuperación de conexión, detalle y mapas, estimación compatible con la plataforma y copia del enlace. Capturas 01–03, 11–13, 41–44, 50 y 56. |
| HU-07 | Inicio, destino, borrador, ubicación centrada, salida y comienzo de grabación desde un plan. Capturas 24–31 y 57. |
| HU-06, HU-08, HU-09, HU-12 | Cuatro puntos simulados, 0,05 km, pausa, imagen local, historial, GPX 1.1 y enlace de ruta publicada al finalizar. Capturas 32–40, 45 y 51–55. |
| HU-10 | Búsqueda, ficha, bloqueo y rol con reversión y registro de eventos. Capturas 18–23 y 49. |
| HU-11 | Sigue pendiente la certificación de mapas en modo avión y en campo. La interfaz web informa del límite. |

La primera revisión cubrió 32 suites y los emuladores de Auth y Firestore. El informe de campo posterior actualiza la evidencia de Storage, mapas y GPS.

---


> **Revisión técnica consolidada 2026-09-17 (MapLibre GL — desbloqueo Android/web).**
> Regla de validación vigente: **100% solo con matriz Expo Go + web localhost + `/ui-review` sin blockers + OK del usuario**. Todo lo demás declara su % real.
>
> **Corte histórico (revisión QA + auditoría 2026-12-25; correcciones P0/P1 verificadas en `npm test` `32/32` y `tsc` 0 errores — pendiente deploy, Emulator, Expo Go y dispositivo físico):**
>
> - **🟢 Sólidas:** HU-01 (90%), HU-02 (85%), HU-07 (85%), HU-10 (90%).
> - **🟡 Implementadas en código (pendiente deploy / Emulator / Expo Go / dispositivo físico):** HU-03 (75%), HU-04 (55%), HU-05 (75%), HU-06 (60%), HU-08 (60%), HU-09 (60%), HU-12 (70%), HU-13 (75%).
> - **⏳ Roadmap:** HU-11 (certificar offline en campo, S3 / V2 nativo).
> - **🔴 RF Won't (sin HU):** RF-24, RF-33, RF-34, RF-35, RF-42, RF-43.
> - **Por macro-entrega (equivalencia con los 5 sprints de `docs/informe-formal/03-sprints.md`):** Entrega 1 (`S1` → HU-01/02) · Entrega 2 (`S2` HU-03 + `S3` HU-07/08/12/13) · Entrega 3 (`S4` HU-04/06/11 + `S5` HU-05/09/10).
> - **Regla T9.** La aceptación exige pruebas en emuladores, revisión de interfaz, pruebas en teléfonos físicos y conformidad del equipo. El GPS en segundo plano requiere una compilación nativa.
> - **Roles vigentes:** `user` y `admin` (sin rol moderador). **HU-09** = compartir ruta recién grabada (RF-36/RF-37).

---

## 🧭 Guía Técnica para Desarrolladores y Agentes: Qué Usar (Canónico)

Para evitar duplicaciones, componentes obsoletos o reescrituras innecesarias, todos los agentes y desarrolladores **DEBEN** ceñirse a estos estándares técnicos:

### 1. Mapas e Interfaz Visual (V1 MapLibre — Expo Go + web)

- **Componente Único de Mapa:** [`src/presentation/components/map/TrekMap.tsx`](../src/presentation/components/map/TrekMap.tsx) con [`TrekMapProps`](../src/presentation/components/map/TrekMap.types.ts).
  - Motor: **MapLibre GL JS** (estilo OpenFreeMap, datos OSM, 0 API keys de Google).
  - **Web:** GL JS en el DOM (`TrekMap.web.tsx`).
  - **Android / iOS (Expo Go):** el mismo GL JS en `react-native-webview` (`TrekMap.native.tsx`). No es el SDK de Google: no hay logo Google ni key de billing.
  - **V2 (opcional, rebuild):** `@maplibre/maplibre-react-native` + `expo prebuild`. Mismo contrato; ver `docs/plan/plan_mapas_on_offline.md`.
  - **PROHIBIDO:** `react-native-maps`, `PlanMap.tsx`, teselas PNG caseras, Google Maps API. `OfflineRouteMap.tsx` solo puede actuar como fallback neutral de GPX cuando el renderer PMTiles no está disponible; no es un basemap.
- **Catálogo de Rutas (HU-03 Lista):**
  - La tarjeta [`RouteCard.tsx`](../src/presentation/views/explore/RouteCard.tsx) usa `route.coverImageUrl || route.photos?.[0]` o el placeholder andino.
  - **CERO mapas en el feed.**
- **Packs (HU-04, no el detalle):** un archivo PMTiles/MBTiles por ruta. El detalle HU-03 es **online** y no descarga mapa. Anexo: `docs/plan/offline_maps.md`.

### 2. Formatos GPS y Cálculos Geográficos

- **Parsers y Serializadores:** [`src/core/domain/trackFormats.ts`](../src/core/domain/trackFormats.ts).
  - `parseGPX(xml)`: extrae trackpoints, elevación, tiempos y waypoints.
  - `buildGPX` / `buildGPX11`: XML GPX 1.1 canónico (Garmin, Strava, Wikiloc).
  - `toGeoJSON(track)`: capa de usuario para MapLibre (FeatureCollection `[lng,lat]`).
  - `parseKML(kml)`, `parseCSV(csv)`: importación de formatos abiertos.
  - `simplifyTrack(points, toleranceM)`: Ramer-Douglas-Peucker.
- **Packs de fondo (HU-04):** [`src/core/domain/mapPackFormats.ts`](../src/core/domain/mapPackFormats.ts).
  - Detecta `.pmtiles` (V1) vs `.mbtiles` (V2 / `pmtiles convert`).
  - `ResolveOfflinePackUseCase` → `TrekMap.offlinePackPath` pinta `pmtiles://` en el mismo `TrekMap`.
- **Bounding Box y Estimación:** [`src/core/domain/geoBounds.ts`](../src/core/domain/geoBounds.ts).
  - `computeBoundingBox(points, padding)`: calcula límites de encuadre geográfico.
  - `boundsToRegion(bounds)`: genera deltas para la cámara del mapa.
  - `estimateTileCount(bounds, minZ, maxZ)` y `estimateDownloadSizeMB(count)`: cálculo matemático real de descarga.
- **Casos de Uso:**
  - Importar archivo de ruta (HU-07): [`ImportTrackFileUseCase`](../src/core/application/plan/ImportTrackFile.usecase.ts).
  - Exportar actividad a GPX (HU-08): [`ExportTrackFileUseCase`](../src/core/application/activity/ExportTrackFile.usecase.ts).

### 3. Firestore y Base de Datos Anti-Colapso

- **Catálogo Paginado:** Usar `routeService.listPublishedRoutesPaginated(pageSize, lastVisibleDoc)` con cursor (`limit` + `startAfter`). Nunca hacer queries abiertas sin límite.
- **Actividades Largas (>500 puntos):** Los puntos completos se conservan localmente en SQLite/AsyncStorage; no se escriben arrays ni subcolecciones `points` en Firestore. El GPX terminado usa Firebase Storage privado y Firestore solo guarda sus metadatos/estado.
- **Regla Triple:** Si agregas un campo a una entidad, debe figurar en `types.ts`, `firestore.rules` y `DATABASE.md`.

---

## HU-01: Registrar Cuenta — 🟢 90% funcional

- **Rol:** Visitante.
- **Narrativa:** **Como** usuario nuevo **quiero** registrar una cuenta con mis datos y acceso **para** ingresar a las funciones protegidas y gestionar mi perfil de senderista.
- **Criterios de Aceptación (DoD):**
  1. ✅ Acceso al formulario: modo "Registrarse" en `src/presentation/views/auth/AuthView.tsx` o botón de registro en el Drawer.
  2. ✅ Campos obligatorios: Nombre Completo, Correo, Alias, Contraseña, Confirmación y Checkbox de Normas de Seguridad en Montaña.
  3. ✅ Validación Zod estricta (`RegisterSchema`): formato correo, mín. 8 caracteres, coincidencia exacta, normalización de alias (sin `@`/espacios), términos obligatorios.
  4. ✅ Unicidad: `auth/email-already-in-use` con mensaje amigable en español.
  5. ✅ Rol automático `user`, `summitsCount: 0`, `isBlocked: false`.
  6. ✅ Post-registro: éxito + `signOut` inmediato + retorno a login (sin sesión espuria).
- **Estado real y brecha (10%):** flujo base cubierto en suites (`auth_hu1_hu2` 23/23). Bug de `RegisterForm` (no mostrar error de contraseñas distintas cuando otros campos fallan) **corregido en código** (`.superRefine` con `path: ['confirmPassword']`). Falta: verificación de email y matriz en dev-build limpio.
- **Mapeo Técnico:**
  - _Dominio:_ `src/core/domain/auth.schemas.ts` (`RegisterSchema`, `UserProfileSchema`).
  - _Aplicación:_ `src/core/application/auth/RegisterUser.usecase.ts`.
  - _Infraestructura:_ `src/infrastructure/database/userProfileService.ts`, Firebase Auth + Firestore (`users/{uid}`).
  - _Presentación:_ `src/presentation/views/auth/RegisterForm.tsx`, `AuthView.tsx`.

---

## HU-02: Sesión, Perfil e Identidad — 🟢 85% (refinamiento)

- **Rol:** Usuario registrado / Administrador.
- **Narrativa:** **Como** usuario registrado **quiero** gestionar mi sesión, consultar mi perfil y actualizar mis datos **para** mantener mi identidad al día.
- **Criterios de Aceptación (DoD):**
  1. ✅ Acceso desde "Iniciar Sesión" o ante acción protegida.
  2. ✅ Campos: correo + contraseña.
  3. ✅ Contraseña con toggle `Eye`/`EyeOff`.
  4. ✅ `LoginSchema`; credencial inválida = error sin sesión.
  5. ✅ Discriminación credencial inválida vs `isNetworkError`.
  6. ✅ `isBlocked === true` rechaza login con mensaje "suspendida".
  7. ✅ Sesión persistente en AsyncStorage `trekkin_auth_user`.
  8. ✅ Avatar con inicial + nombre + badge (`ADMINISTRADOR`/`SENDERISTA`) en Drawer y `ProfileView`.
  9. ✅ Cierre seguro: `signOut` + purga local + retorno a visitante.
  10. ✅ `ProfileView`: muestra avatar con inicial, alias, rol y correo solo lectura (sin métricas, montaña ni tema: fuera de alcance) + botón `"Cambiar contraseña"` abriendo `ChangePasswordModal` (`ChangePasswordSchema` + `ChangePasswordUseCase`, `auth_hu1_hu2` 30/30).
  11. ✅ `EditProfileView`: edita `displayName`/`username` con `UpdateProfileSchema` (3–150 / regex `/^[a-zA-Z0-9_.]+$/`), email solo lectura, sin teléfono (alcance/privacidad), sin tema ni datos de montaña (fuera de alcance), Guardar/Descartar.
- **Estado real y brecha (15%):** alcance editable oficial = estrictamente `displayName` + `username` (sin bio/sangre/emergencia/tema). **Implementado y verificado en suites (`auth_hu1_hu2` 30/30):** `ChangePasswordModal`/`ChangePasswordUseCase` (`BK-042`), `AuthView` en `login` con `< Volver` y `maxWidth: 520`, `LoginForm` red, limpieza de sesión en `onAuthStateChanged`, guardia web-only + `isBlocked` en `loginWithGoogle`, propagación de `updateProfile` y `HomeView.tsx` eliminado. Falta matriz Expo Go / dev-build y `/ui-review`.
- **Mapeo Técnico:**
  - _Dominio:_ `LoginSchema`, `UpdateProfileSchema`, `ChangePasswordSchema` en `src/core/domain/auth.schemas.ts`; `UserProfile` en `types.ts`.
  - _Aplicación:_ `LoginUser` / `LogoutUser` / `UpdateUserProfile` / `ChangePassword` usecases.
  - _Infraestructura:_ `src/infrastructure/auth/AuthContext.tsx`, `userProfileService.ts`.
  - _Presentación:_ `LoginForm.tsx`, `ProfileView.tsx`, `EditProfileView.tsx`, `ChangePasswordModal.tsx`.

---

## HU-03: Explorar y Consultar Rutas — 🟡 75% (corregido en código; pendiente deploy/campo)

- **Rol:** Visitante / Senderista.
- **Narrativa:** **Como** senderista o visitante **quiero** explorar el catálogo público, buscar y ver el detalle técnico con mapa **para** evaluar la excursión antes de salir.
- **Criterios de Aceptación (DoD):**
  1. ✅ Guest libre: `ExploreView` es la entrada; catálogo + detalle públicos.
  2. ✅ Búsqueda texto + chips dificultad (`Todas/Fácil/Moderado/Difícil/Experto`) con `RouteFiltersSchema`.
  3. ✅ `RouteCard`: nombre, tramo inicio→fin, km, horas, badge dificultad, modalidad sugerida (`Solo`/`Acompañado`, fallback `Modalidad no especificada` en docs legacy sin el campo), foto de portada real del usuario (`coverImageUrl || photos[0]`) sin peticiones de mapas.
  4. ✅ `RouteDetailView`: header andino, badge desnivel, métricas (distancia/desnivel/tiempo/modalidad), itinerario, checkpoints con categoría/notas.
  5. ✅ Mapa online con `TrekMap` (MapLibre GL JS): OpenFreeMap, trazado desde el `RoutePreview` compacto y acotado de Firestore, marcadores inicio/fin/checkpoints. Rutas legacy sin preview pueden usar `waypoints` como fallback, acotados antes de pintar. El detalle no solicita GPX/PMTiles a Storage ni entrega `offlinePackPath` al mapa. 0 Google Maps SDK.
  6. ✅ Paginación y control de carga: `routeService.listPublishedRoutesPaginated` para consumo eficiente de Firestore.
  7. ✅ Gate amigable: detalle público para visitantes; descarga/tracking requieren autenticación. La descarga además exige un par GPX + PMTiles publicado y válido (ambos `uploaded`, misma versión, MIME/rutas canónicas).
  8. ✅ Publicación: genera y valida un `RoutePreview` versionado y acotado, escribe solo esa geometría pública y elimina `waypoints` completos del documento Firestore.
  9. ✅ Cache local del detalle: AsyncStorage guarda metadata y preview compacto (nunca bytes de artefactos), con identidad por ruta + versión/hash del preview; capacidad máxima de 30 detalles y refresco desde Firestore tipo stale-while-revalidate.
- **Estado real y brecha (25%):** **corregido y verificado en código/QA web (`BK-061`/`BK-064`, suites `32/32`):** `isGuest`/`exitGuest` en `App.tsx`, índice compuesto en `firestore.indexes.json` (pendiente deploy), `RouteDetailSupport` exige par GPX+PMTiles válido, `RouteSchema` preserva `downloadUrl`/`accuracy`/`coverImageUrl`, `GetRouteDetailWithCache` + `RouteDetailCacheRepository.remove` cableado en `RouteDetailView.tsx` (tests + `tsc` OK), cambios consecutivos de `mapTheme` en `TrekMap.web.tsx` (re-QA web PASS: 4 cambios seguidos), chips `Fácil`/`Difícil` con tilde (`ExploreView`), duración `<60 min` en minutos (`format.ts`/`RouteCard`), `maxWidth: 960` web y `seed-routes-propuesta.mjs` / `seed-firestore.mjs` (`preview` + sin `waypoints` + sin passwords hardcodeadas; pendiente ejecución QA en vivo de seeds). Siguen pendientes deploy Firebase, Emulator, Expo Go/dispositivo y revisión UI humana. Plan: `docs/plan/plan_mapas_on_offline.md`.
- **Mapeo Técnico:**
  - _Dominio:_ `src/core/domain/route.schemas.ts`, `routePreview.ts`, `routePreview.schemas.ts`, `routeCatalog.ts` (`formatModalityLabel` RF-07).
  - _Aplicación:_ `ListPublishedRoutes` / `SearchRoutes` / `GetRouteDetail` / `GetRouteDetailWithCache` / `RouteDetailSupport` / `PublishRoute` usecases.
  - _Infraestructura:_ `src/infrastructure/database/routeService.ts` (detalle, preview y publicación), `src/infrastructure/persistence/routeDetailCache.ts` + `RouteDetailCacheRepository` (AsyncStorage), `src/infrastructure/map/mapStyle.ts`.
  - _Presentación:_ `ExploreView.tsx`, `RouteCard.tsx`, `RouteDetailView.tsx`, `TrekMap` (`TrekMap.web.tsx` / `TrekMap.native.tsx`, prop `mapTheme`: `dark`/`light`/`satellite`, default `dark`).
  - _Suite:_ `src/tests/catalog_hu3.test.ts`, `route_preview_hu3.test.ts`, `route_publication_artifacts.test.ts`, `route_detail_online_hu3.test.ts`, `route_detail_cache_hu3.test.ts`, `firestore_rules_published_preview.test.ts`, `map_service_hu3.test.ts`.

---

## HU-04: Descargar Ruta Offline — 🟡 55% en progreso

- **Rol:** Senderista autenticado.
- **Narrativa:** **Como** senderista sin cobertura **quiero** descargar ruta + mapa base **para** consultarla en campo sin internet.
- **Criterios de Aceptación (DoD):**
  1. ✅ `RouteDetailView` ofrece descarga solo a usuarios autenticados y cuando el par GPX + PMTiles está completo, `uploaded`, versionado en conjunto y cumple los metadatos/rutas canónicas publicados.
  2. ✅ Estimación previa basada en los tamaños publicados de GPX y PMTiles más la metadata básica de ruta, con gate de espacio en disco (`CheckOfflineSpace`: bloquea Confirmar si no alcanza, advierte si el dispositivo no informa).
  3. ✅ `tileCacheDB` descarga los artefactos binarios separados desde Firebase Storage, verifica tamaño/hash y cabecera PMTiles, los promueve atómicamente y persiste un manifiesto v2; Firestore conserva solo metadatos.
  4. ✅ Tras validar la integridad del GPX descargado, la traza local del manifiesto se obtiene parseando ese GPX (geometría exacta); no se deriva del preview ni de los waypoints públicos. PMTiles sigue siendo un artefacto Storage separado para el mapa base.
  5. ✅ Corte de red → auto-pausa con avance conservado: el usecase no limpia temporales ante errores reanudables (`isResumableDownloadError`) y `tileCacheDB` reutiliza artefactos verificados (tamaño/SHA/cabecera/traza) al Reanudar; ante corrupción se limpia y se reintenta desde cero.
  6. ⚠️ Modo avión: `TrekMap.offlinePackPath` resuelve el PMTiles local a `pmtiles://` y cambia el estilo; si el renderer no está disponible, el GPX/trail se muestra con fallback neutral. Falta evidencia del renderer PMTiles en frío en dispositivos físicos.
- **Avance de campo.** Metro empaqueta MapLibre, su worker, CSS y PMTiles. La WebView lee rangos a través del puente local. La web usa IndexedDB y, en la exportación estática, un service worker para el arranque. Se verificaron la reanudación HTTP 206, la validación del paquete y el respaldo GPX. Sigue pendiente probar modo avión en teléfonos físicos.
- **Descarga con respuesta lenta (HU-03 y HU-04).** La cabecera usa la vista previa del catálogo. La descarga espera la ficha completa de caché o del servidor. La prueba [field_flow.py](../scripts/qa/field_flow.py) retrasa Firestore y comprueba que se conservan los tres puntos de interés de UNANDES–UCB al reiniciar Chromium sin red. Las copias anteriores incompletas requieren una nueva descarga.
- **Mapeo Técnico:**
  - _Dominio:_ `src/core/domain/offline.ts`, `src/core/domain/offline.schemas.ts`, `src/core/domain/routeArtifacts.schemas.ts`, `src/core/domain/mapPackFormats.ts`.
  - _Aplicación:_ `CheckRouteDownloadAvailability` / `DownloadRouteOffline` / `EstimateRouteDownloadSize` / `CheckOfflineSpace` / `ResolveOfflinePack` usecases; `ValidateRoutePublicationUseCase` valida el par publicado.
  - _Infraestructura:_ `src/infrastructure/persistence/tileCacheDB.ts`, `src/infrastructure/map/mapStyle.ts` (`buildOfflineVectorStyle`). Destino: `expo-file-system`.
  - _Presentación:_ `DownloadRouteModal.tsx`, `DownloadsView.tsx`, `TrekMap` (`offlinePackPath`).
  - _Suite:_ `src/tests/offline_bundle.test.ts`, `offline_hu4.test.ts`, `storage_rules_route_bundle.test.ts`, `offline_map_fallback.test.ts`, `map_pack_formats.test.ts`, `route_publication_artifacts.test.ts`, `route_detail_online_hu3.test.ts`.

---

## HU-05: Compartir Ruta Publicada — 🟡 75% (corregido en código; pendiente dispositivo)

- **Rol:** Senderista / Usuario.
- **Narrativa:** **Como** usuario **quiero** compartir una ruta pública por enlace y mensajería **para** difundirla con mi grupo.
- **Criterios de Aceptación (DoD):**
  1. ✅ Botón compartir en `RouteDetailView` con gate de sesión: invitado → `AuthView` conservando `pendingRouteId` + `pendingShareRouteId`; tras login se reabre el `ShareModal` solo (`autoOpenShare`).
  2. ✅ `ShareRouteUseCase` exige `status === 'published'`.
  3. ✅ URL canónica `trekkin-app://r/{routeId}` por `routeId` Firestore, sin duplicar colecciones.
  4. ✅ `ShareModal`: resumen visible (nombre + distancia + tiempo + dificultad) + caja enlace + "Copiar enlace" (`expo-clipboard` + feedback) + Share Sheet nativo.
  5. ✅ El enlace abre el detalle en `App.tsx`. El adaptador web usa `/#/r/{id}` y admite retroceso sin reescrituras del servidor. El nativo usa `Linking.addEventListener`.
  6. ⚠️ Exportación de archivo: `ExportTrackFileUseCase` genera el `.gpx`; falta verificar el adjunto en el share sheet nativo.
- **Estado real y brecha (25%):** `ShareModal` **corregido en código** (valida retorno `"shared" | "dismissed"` y deps `[route.id, route.status, route.title]`; `share_hu5` 12/12). Pendientes: Firebase Emulator, share sheet nativo en Android/iOS, adjunto GPX real, Expo Go UI y revisión UI completa.
- **Mapeo Técnico:**
  - _Dominio:_ `src/core/domain/share.schemas.ts`, `src/core/domain/trackFormats.ts`.
  - _Aplicación:_ `ShareRoute` / `CopyShareLink` / `PublishShareLink` / `ExportTrackFile` usecases.
  - _Infraestructura:_ `src/infrastructure/share/shareService.ts`.
  - _Presentación:_ `ShareModal.tsx` (resumen + copiar + share sheet), `RouteDetailView.tsx` (gate `onShareRequireAuth`/`autoOpenShare`), `App.tsx` Gate (`pendingShareRouteId`), `ExploreView.tsx` (passthrough al detalle interno).
  - _Suite:_ `src/tests/share_hu5.test.ts`.

---

## HU-06: Realizar una Ruta Existente — 🟡 60% en progreso

- **Rol:** Senderista registrado.
- **Narrativa:** **Como** senderista en campo **quiero** seguir una ruta con GPS en vivo **para** guiarme por el trazado oficial, chequear checkpoints y guardar mi historial.
- **Criterios de Aceptación (DoD):**
  1. ⚠️ `PrepareView`: muestra ruta + GPS + distancia al inicio.
  2. ✅ `TrackingView`: trazado oficial + track GPS + posición + HUD sobre `<TrekMap />`.
  3. ✅ Paradas visitadas por proximidad y manualmente desde `TrackingView` con confirmación y `VisitCheckpoint.usecase.ts`.
  4. ✅ Pausa/reanuda/finaliza con `completed`/`incomplete` + autosave local + guardado en Firestore.
  5. ⚠️ Background GPS: task, permisos y persistencia serializada están implementados; falta verificar pantalla bloqueada, app terminada y endurance en dispositivos.
- **Avance de campo.** Se probó el ciclo completo de preparación, grabación y cierre sin red, así como la recuperación desde otro navegador. La cola de reintentos aplica esperas de 30, 60, 120, 240 y hasta 600 segundos y permite reintentar un GPX concreto. Los lotes GPS se verificaron con SQLite real y sensores simulados. Falta la matriz física.
- **Mapeo Técnico:**
  - _Dominio:_ `src/core/domain/activity.ts`, `activity.schemas.ts`, `calculations.ts`.
  - _Aplicación:_ `Start/Begin/RecordPoint/Pause/Resume/Finish/List/GetActivity` usecases.
  - _Infraestructura:_ `activityService.ts`, `locationService.ts`, `useActivityStore.ts`.
  - _Presentación:_ `ActivityView`, `PrepareView`, `TrackingView`, `ResultView`, `HistoryView`.
  - _Suite:_ `src/tests/activity_hu6.test.ts`.

---

## HU-07: Planificar Nueva Ruta (Borrador) — 🟢 85% funcional

- **Rol:** Senderista autenticado.
- **Narrativa:** **Como** explorador **quiero** trazar puntos provisionales o importar un archivo de ruta **para** consolidar datos antes de la expedición.
- **Criterios de Aceptación (DoD):**
  1. ✅ Acceso desde Drawer (perfil/explorar; `HomeView.tsx` eliminado).
  2. ✅ Nombre provisional obligatorio.
  3. ✅ Trazado interactivo de waypoints sobre mapa nativo con callbacks de coordenadas.
  4. ✅ Importación desde `PlanImport` con selector web y nativo. `ImportTrackFileUseCase` interpreta `.gpx`, `.kml` y `.csv`; `toGeoJSON` deja el track listo para MapLibre.
  5. ✅ Dual: Firestore `routes/{id}` `status:'draft'` + autosave Zustand/AsyncStorage.
  6. ✅ `DraftsView` + `PlanEditorView` (listar y editar borradores).
  7. ✅ Edición geométrica fina (`BK-041`): `undoLastWaypoint`, `clearWaypoints` (confirmación inline) y `moveWaypoint` (`N/S/E/O` + lat/lng inline) en `usePlanStore`, `CreateRouteView` y `PlanEditorView`.
- **Estado real y brecha (15%):** **implementado en código (`plan_hu7` 22/22):** orden local-first en `SaveDraft`, comparación `updatedAt` en `GetDraft`, banners de error en `DraftsView` y `CreateRouteView`, `locationService` en `StartPointConfirmView`, chequeo de sesión del mismo plan en `RecordView` y controles undo/clear/move. Faltan Emulator, Expo Go UI y `/ui-review`.
- **Mapeo Técnico:**
  - _Dominio:_ `src/core/domain/plan.ts`, `plan.schemas.ts`, `src/core/domain/trackFormats.ts`.
  - _Aplicación:_ `SaveDraft`, `GetDraft`, `UpdatePlan`, `ConfirmStartPoint`, `MarkReadyForGps`, `ImportTrackFile`.
  - _Infraestructura:_ `routeService.ts`, `usePlanStore.ts`.
  - _Presentación:_ `CreateRouteView`, `PlanEditorView`, `DraftsView`.
  - _Suites:_ `src/tests/plan_hu7.test.ts`, `src/tests/track_formats_hu7_hu8.test.ts`.

---

## HU-08: Grabar Ruta con GPS — 🟡 60% (corregido en código; pendiente dispositivo)

- **Rol:** Senderista autenticado.
- **Narrativa:** **Como** montañista **quiero** registrar el trayecto con GPS **para** medir distancia real, paradas y exportar una ruta auténtica.
- **Criterios de Aceptación (DoD):**
  1. ✅ Muestreo lat/lng/alt + `cleanTrack` (jitter/saltos) + descarte `accuracy > 25 m`.
  2. ✅ Checkpoints con 7 categorías Zod + alta manual (`AddCheckpointModal`) en la posición GPS.
  3. ✅ Resumen: distancia, ritmo, velocidad, desnivel; persistencia local y sincronización retryable de metadatos/GPX.
  4. ✅ Exportación GPX 1.1 desde el resumen (`ExportTrackFile` + share/descarga).
  5. ✅ Protección anti-colapso: sin arrays GPS ni `points/{chunkIndex}` en Firestore; GPX en Storage con reglas owner-only y límite de tamaño.
  6. ⚠️ Grabación con pantalla apagada: task y configuración nativa están implementados, pero no hay evidencia de dispositivo para pantalla apagada, app terminada ni endurance.
  7. ✅ Handoff HU-07→HU-08: `ReadyForGpsView` inicia GPS (`StartRecordingFromPlan` + `TrackingView` High).
- **Avance de campo.** El primer punto tras la pausa inicia otro tramo. SQLite v2 conserva la separación durante la recuperación. El mapa, el respaldo SVG y la exportación GPX respetan los tramos. Se comprobó el envío a Storage emulado, un rechazo controlado, el reintento manual y la recuperación de los ocho puntos en dos tramos. Sigue pendiente la prueba de pantalla bloqueada.
- **Continuidad al abrir la cámara (HU-06, HU-08 y HU-12).** En Android sin servicios de Google, la comprobación del permiso conserva el servicio GPS de la misma sesión mientras la cámara cubre la app. La simulación de [background_location.test.ts](../src/tests/background_location.test.ts) recuperó tres posiciones sin reinicios y rechazó otra cuenta. Queda pendiente la validación en un teléfono físico.
- **Mapeo Técnico:**
  - _Dominio:_ `activity.schemas.ts`, `calculations.ts`, `src/core/domain/trackFormats.ts` (`toGeoJSON`, `buildGPX11`).
  - _Aplicación:_ `StartRecordingFromPlan`, `AddCheckpoint`, `RecordPoint` (`classifyPointDiscard`), `FinishActivity`, `ExportTrackFile`.
  - _Infraestructura:_ `activityService.ts` (+ `sanitizeDoc.ts`), `locationService.ts` (`RECORDING_WATCH_OPTIONS`), `useActivityStore.ts` (`mapTrack`, `gpsStats`/`gpsEvents`), `activityTrackDb.ts` (`loadTrackPoints`).
  - _Presentación:_ `RecordView` → `TrackingView` (track completo, fit free único y diag GPS) / `ResultView`, `AddCheckpointModal`.
  - _Suites:_ `src/tests/activity_hu8.test.ts`, `src/tests/map_hu8.test.ts`, `src/tests/activity_record_sqlite.test.ts`, `src/tests/activity_store.test.ts`, `src/tests/activity_store_sqlite.test.ts`, `src/tests/track_formats_hu7_hu8.test.ts`.

---

## HU-09: Compartir ruta recién grabada — 🟡 60% funcional

- **Rol:** Usuario.
- **Narrativa:** **Como** usuario de la aplicación **quiero** compartir una ruta que acabo de grabar y guardar **para** enviar el enlace de la ruta a otras personas mediante WhatsApp, redes sociales, mensajería u otros medios disponibles en el dispositivo.
- **Criterios de Aceptación (DoD):**
  1. ✅ El usuario finaliza la grabación desde “Grabar Recorrido”; el sistema detiene el GPS y calcula métricas (distancia, duración, dificultad sugerida, puntos registrados).
  2. ✅ El resumen muestra trazado, distancia, duración y estado (`completed` / `incomplete`).
  3. ⚠️ **Compartir desde el resumen** verificado en web con `ResultView` y `ShareModal` para una ruta vinculada publicada (55). Una actividad libre ofrece exportar el GPX (52). Falta comprobar la hoja nativa en dispositivo.
  4. ✅ `ShareRoute` valida `status === 'published'` antes de generar enlace (rutas no publicables no comparten enlace público).
  5. ✅ Enlace canónico `trekkin-app://r/{routeId}` + `Linking` en `App.tsx`.
  6. ✅ Al abrir enlace sin sesión: `RouteDetailView` + `onRequireAuth` → `AuthView`; tras login se conserva `pendingRouteId`.
  7. ⚠️ Tras registro/login, redirección al detalle de la ruta compartida: parcial — deep link abre detalle; flujo post-registro con ruta pendiente requiere matriz en dispositivo.
  8. ⚠️ Share sheet nativo con enlace (no solo GPX) desde resumen de grabación: pendiente en dispositivo.
  9. ✅ Mensaje de error tipado si la ruta no es compartible (`ShareRoute` / `share.schemas`).
- **Estado real y brecha (40%):** decisión oficial del equipo = **HU-09 es "Compartir ruta recién grabada" (RF-36/RF-37; roles vigentes siguen siendo `user` | `admin`, sin moderador)**. Botón Compartir enlace en `ResultView` (`ShareModal` cuando la ruta esté `published`, o aviso claro si aún es borrador) **agregado en código**. Pendientes: UAT completa (WhatsApp, usuario no autenticado, ruta no publicable) y conservación del enlace tras registro en dispositivo.
- **Mapeo Técnico:**
  - _Dominio:_ `share.schemas.ts`, `activity.schemas.ts`, `calculations.ts` (`suggestRouteDifficulty`).
  - _Aplicación:_ `ShareRoute`, `CopyShareLink`, `FinishActivity`, `ExportTrackFile`.
  - _Infraestructura:_ `shareService.buildShareUrl`, `Linking` en `App.tsx`, `routeService`.
  - _Presentación:_ `ResultView`, `ShareModal`, `RouteDetailView`.
  - _Suites:_ `share_hu5.test.ts`, `gpx_delivery.test.ts` (base); faltan casos HU-09 específicos desde resumen de grabación.

---

## HU-10: Gestionar Usuarios y Roles — 🟢 90% funcional

- **Rol:** Administrador.
- **Narrativa:** **Como** admin **quiero** listar, detallar, bloquear/desbloquear y cambiar roles con bitácora **para** asegurar la plataforma.
- **Criterios de Aceptación (DoD):**
  1. ✅ "Gestión Usuarios" visible y accesible solo si `role === 'admin'`.
  2. ✅ Filtros texto + estado (`Todos/Activos/Bloqueados`) + rol (`Todos/Usuarios/Admins`) con `UserFiltersSchema`.
  3. ✅ `UserDetailView`: UID, nombre, alias, correo, rol, estado de bloqueo, fecha de registro.
  4. ✅ Bloqueo/desbloqueo con modal de confirmación y registro en `accountLogs`; anti-autobloqueo.
  5. ✅ Cambio de roles solo `user`↔`admin` con registro de rol previo y nuevo en auditoría.
  6. ✅ `accountLogs` inmutable en `firestore.rules` con `actorId === auth.uid`.
- **Estado real y brecha (10%):** **implementado en código (`BK-065`, `user_management_hu10` 30/30):** paginación cursor, debounce 300 ms, `applyAdminUserMutationWithLog` (`writeBatch` atómico), validación `actor.role === 'admin'` en `BlockUser`/`UnblockUser`/`AssignRole`, lector UI `"Historial de auditoría"` (`accountLogService.listAccountLogs`) en `UserDetailView`, y hardening de `firestore.rules` (RBAC estricto `role == 'admin'`, PII `users`, anti-autobloqueo/auto-rol). Pendientes: deploy Firebase, Emulator, prueba >50 usuarios en Expo Go y revisión UI.
- **Mapeo Técnico:**
  - _Dominio:_ `userManagement.schemas.ts`, `AccountLogEntry` en `types.ts`.
  - _Aplicación:_ `ListUsers` filtra cada página recibida por su puerto paginado; el cursor es opaco fuera del adaptador. También están `GetUserDetail`, `BlockUser`, `UnblockUser`, `AssignRole`.
  - _Infraestructura:_ `userProfileService.listUsersPage` pagina por ID de documento ascendente para incluir también perfiles legacy sin `createdAt`, solicita un documento adicional para calcular `hasMore` con exactitud y conserva el último documento como cursor. La presentación mantiene el orden global `createdAt` descendente entre páginas, con perfiles sin fecha al final y UID ascendente como desempate. `accountLogService.ts`, `isAdmin()` en `firestore.rules`.
  - _Presentación:_ `UserManagementView`, `UserCard`, `UserDetailView`, `ConfirmActionModal`.
  - _Suite:_ `src/tests/user_management_hu10.test.ts` (incluye recorrido de páginas, terminal, página cruda sin coincidencias, reinicio/UID duplicados, guardia de solicitudes y reintento). Verificación local reportada aparte; prueba Expo Go y revisión UI pendientes.

---

## HU-11: Certificar offline en campo — 🟡 Roadmap (RF-10)

- **Rol:** Senderista autenticado.
- **Narrativa:** **Como** senderista sin cobertura **quiero** confirmar que la ruta descargada funciona en modo avión **para** usarla con confianza en expedición.
- **Criterios de Aceptación (DoD):**
  1. Matriz UAT Android/iOS: descarga → modo avión → mapa PMTiles en frío + trazado GPX visible.
  2. Badge/lista offline coherente en `DownloadsView`.
  3. Evidencia documentada en esta sección (capturas + dispositivo/OS).
- **RF asociados:** RF-10, RNF-01.
- **Sprint:** S3.
- **Extiende:** HU-04.
- **Estado.** La web abrió cinco rutas tras reiniciar Chromium sin conexión. Se probó el documento de WebView con lecturas parciales simuladas. La certificación Android e iOS sigue pendiente.

---

## HU-12: Fotos georreferenciadas en grabación — 🟡 70% (corregido en código; RF-29)

- **Rol:** Senderista autenticado.
- **Narrativa:** **Como** explorador en levantamiento **quiero** adjuntar fotos a la ruta o a un punto **para** enriquecer el registro de campo.
- **Criterios de Aceptación (DoD):**
  1. ✅ Cámara y galería durante la grabación. La web usa vídeo sin audio y selección de archivo. La aplicación móvil usa Expo ImagePicker.
  2. ✅ Las fotos se guardan en IndexedDB en web y en el directorio de documentos de la app móvil. El punto conserva la referencia local. Firestore solo recibe los metadatos de la parada.
  3. ✅ Recuperación tras interrupción (RNF-02): paradas con foto viajan en el autosave existente (`saveLiveForPersistence`); sin subida a Storage.
- **RF asociados:** RF-29.
- **Sprint:** S2.
- **Extiende:** HU-08.
- **Estado.** 70% formal. Permiso denegado, cancelación, foto y galería verificados con cámara virtual. Faltan la cámara física, los permisos reales y la prueba de aceptación.

---

## HU-13: Filtros avanzados en catálogo — 🟡 75% en código (RF-06)

- **Rol:** Visitante / usuario autenticado.
- **Narrativa:** **Como** usuario del catálogo **quiero** filtrar por distancia y duración **para** encontrar rutas acordes a mi tiempo y condición física.
- **Criterios de Aceptación (DoD):**
  1. ✅ Filtros por rango de distancia (`all` / `<10 km` / `10–25 km` / `>25 km`) y duración (`all` / `≤2 h` / `2–6 h` / `>6 h`) en barra `Filtros` colapsable de `ExploreView` + botón `Limpiar`.
  2. ✅ Combinables con búsqueda por texto y dificultad existentes (`SearchRoutes.usecase.ts` + `RouteFiltersSchema`).
  3. ✅ Suite `catalog_hu3.test.ts` ampliada con límites, combinación, conflictos y Zod inválido (exit 0).
- **RF asociados:** RF-06 (completar distancia + duración).
- **Sprint:** S2.
- **Extiende:** HU-03.
- **Estado:** 🟡 75% — implementado en código y suites; pendiente validación visual Expo Go y `/ui-review`.

---

## Matriz de Estado Real y Suites

| HU        | Módulo                 | Estado real | Suite Automatizada                                                                                                                                                                                                                                                  |
| :-------- | :--------------------- | :---------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **HU-01** | Registro               |   🟢 90%    | `auth_hu1_hu2.test.ts`                                                                                                                                                                                                                                              |
| **HU-02** | Sesión y perfil        |   🟢 85%    | `auth_hu1_hu2.test.ts`                                                                                                                                                                                                                                              |
| **HU-03** | Explorar y mapa        |   🟡 75%    | `catalog_hu3.test.ts`, `route_preview_hu3.test.ts`, `route_publication_artifacts.test.ts`, `route_detail_online_hu3.test.ts`, `route_detail_cache_hu3.test.ts`, `firestore_rules_published_preview.test.ts`, `map_service_hu3.test.ts`                              |
| **HU-04** | Descarga offline       |   🟡 55%    | `offline_bundle.test.ts`, `offline_hu4.test.ts`, `storage_rules_route_bundle.test.ts`, `offline_map_fallback.test.ts`, `map_pack_formats.test.ts`, `route_publication_artifacts.test.ts`, `route_detail_online_hu3.test.ts`                                         |
| **HU-05** | Compartir ruta         |   🟡 75%    | `share_hu5.test.ts` + `gpx_delivery.test.ts`                                                                                                                                                                                                                        |
| **HU-06** | Realizar ruta (guía)   |   🟡 60%    | `activity_hu6.test.ts`, `activity_store.test.ts`, `activity_record_sqlite.test.ts`                                                                                                                                                                                  |
| **HU-07** | Planificar borrador    |   🟢 85%    | `plan_hu7.test.ts` + `track_formats_hu7_hu8.test.ts`                                                                                                                                                                                                                |
| **HU-08** | Grabar GPS y GPX       |   🟡 60%    | `activity_hu8.test.ts`, `map_hu8.test.ts`, `activity_record_sqlite.test.ts`, `activity_store.test.ts`, `activity_store_sqlite.test.ts`, `track_formats_hu7_hu8.test.ts`, `activity_track_db.test.ts`, `activity_gpx_storage.test.ts`, `background_location.test.ts` |
| **HU-09** | Compartir ruta grabada |   🟡 60%    | `share_hu5.test.ts`, `gpx_delivery.test.ts` (base); UAT HU-09 pendiente                                                                                                                                                                                             |
| **HU-10** | Admin y roles          |   🟢 90%    | `user_management_hu10.test.ts`                                                                                                                                                                                                                                      |
| **HU-11** | Offline certificado    |  ⏳ Roadmap | UAT campo (extiende HU-04 / V2 nativo)                                                                                                                                                                                                                              |
| **HU-12** | Fotos en grabación     |   🟡 70%    | `activity_hu8.test.ts` (casos 19–21; RF-29)                                                                                                                                                                                                                         |
| **HU-13** | Filtros catálogo       |   🟡 75%    | `catalog_hu3.test.ts` (RF-06)                                                                                                                                                                                                                                       |

### Matriz T9: evidencia y límites explícitos

`npm test` (suite mayormente pura, con un smoke existente de conectividad Firestore), `npm run lint`, `npx expo-doctor` y `git diff --check` son evidencia local; no equivalen a una prueba de campo ni al Firebase Emulator. La ejecución T9 no debe declarar 100% porque todavía faltan:

- Firebase Emulator cubrió Auth, Firestore y Storage con la base local predeterminada. Falta comprobar las referencias cruzadas de Storage con la base de datos con nombre del entorno de destino.
- Expo Go UI y revisión `/ui-review` completa sin blockers.
- Android/iOS físico: Storage local, renderer PMTiles en frío y modo avión.
- Background con pantalla apagada, app terminada y endurance.
- Share Sheet nativo y adjunto GPX real.

No se usa Firestore para chunks de puntos, no se descarga PNG/raster tile a tile y el único bundle offline es GPX + PMTiles con manifiesto binario atómico. La ruta canónica de mapa es `TrekMap`; el legado `PlanMap`/`tileCache` raster fue retirado.

### Comandos Canónicos de Verificación

```bash
npm run lint   # tsc --noEmit — DEBE quedar en 0 errores
npm test       # 34 programas TypeScript y una prueba de arranque web sin red
npx expo-doctor # obligatorio antes de tocar dependencias o permisos nativos
```

> Nota seed: `scripts/seed-routes-propuesta.mjs` y `scripts/seed-firestore.mjs` ya exigen variables de entorno (`SEED_PASSWORD` / `SEED_TEST_PASSWORD`), sin contraseñas hardcodeadas; `seed-routes-propuesta.mjs` genera `preview` válido, omite `waypoints` al publicar, fija `pmtiles.byteSize >= 4096` y corrige `elevationGainM` (`choro 1250`, `takesi 350`, `valle-animas 270`, `condoriri 300`, `unandes 0` / `18 min`).
> Entorno host Windows: `firebase`, `java`, `eas`, `adb`, `pmtiles` no instalados; `npx expo-doctor` **21/21** (paquetes Expo SDK 57 alineados vía `npx expo install --fix`).
