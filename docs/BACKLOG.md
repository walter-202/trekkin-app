# Trekkin Bolivia · Backlog técnico

Actualizado el 28 de diciembre de 2026. Prioridad P0 para bloqueos de entrega, P1 para funciones de campo y P2 para ampliaciones. Una tarea implementada en código conserva las comprobaciones pendientes de su historia.

## V1.1 y primera entrega de V2

| ID | HU | Alcance | Estado y evidencia | Prioridad |
| --- | --- | --- | --- | --- |
| BK-070 | 06, 08 | RF-38, alerta de desvío y retorno | Implementado. Prueba con GPS simulado sin red y mapa descargado | P1 |
| BK-071 | 03, 04, 07, 08 | Perfil, esfuerzo y conservación de alturas al importar | Implementado. Pruebas de cortes y reapertura del GPX en otra sesión | P1 |
| BK-072 | 03, 04 | RF-39, equipo por terreno, duración y campamento | Implementado. Persistencia local por ruta y cuenta | P1 |
| BK-073 | 03, 10 | Envío y revisión de reportes | Implementado en emuladores. Pendiente activar reglas en destino | P0 |
| BK-074 | 07 | Conflictos de borradores | Implementado. Copia privada y recuperación remota comprobadas con dos sesiones | P0 |
| BK-075 | 03, 13 | RF-40, comparar dos resultados | Primera entrega V2 en código | P2 |
| BK-076 | 06, 08 | Progreso personal por periodos | Primera entrega V2 en código con datos disponibles en el historial | P2 |

[Guía de prueba](CAMPO_V11.md) · [Historias](USER_STORIES.md) · [Protocolo de QA](../scripts/qa/README.md)

## F0 — Base mapa (desbloquea HU-03/04/06/07/08)

| ID | HU | Tarea | Qué cambia | Estado | Pri / Esf |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **BK-001** | HU-03 | MapLibre Native (dev-build) | V2 opcional: plugin `@maplibre/maplibre-react-native` + `expo prebuild`. No hace falta para pintar el detalle. | 🔄 **V2** | P2 · 1d |
| **BK-002** | HU-03 | Motor libre MapLibre GL | OpenFreeMap (vector OSM, 0 keys). Web DOM + WebView Expo Go. Se retira `react-native-maps`. | ✅ **HECHO** | P0 · 1d |
| **BK-003** | HU-03 | `TrekMap` unificado | `TrekMap.web.tsx` / `TrekMap.native.tsx`, polyline, markers, bounds, `onPress`. | ✅ **HECHO** | P0 · 2d |
| **BK-004** | HU-03 | Catálogo liviano | `RouteCard` con foto; 0 mapas en el feed. Vistas de plan/activity/downloads migradas a `TrekMap`. | ✅ **HECHO** | P0 · 0.5d |

---

## F1 — HU-04 Offline real (mapa base y datos)

| ID | HU | Tarea | Qué cambia | Estado | Pri / Esf |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **BK-010** | HU-04 | Casos `CreatePack/DeletePack` | `createDownloadResumable` HTTP Range con `.resume.json` (`pauseActiveDownload`/`cancelActiveDownload`) + `deletePack` en `tileCacheDB` y confirmación inline en `DownloadsView` (pendiente prueba en dispositivo físico). | ✅ **HECHO** | P0 · 2d |
| **BK-011** | HU-04 | Estimación matemática real | `geoBounds.ts`: `estimateTileCount` + `estimateDownloadSizeMB` por bounding box y zooms 12–15. | ✅ **HECHO** | P0 · 0.5d |
| **BK-012** | HU-04 | `packSpec` en Firestore | `isOfflinePackOutdated(manifest, route)` (versión + SHA-256 GPX/PMTiles) + badge `"Actualización disponible"` y acción `"Actualizar"` en `DownloadsView` y `RouteDetailView` (pendiente prueba con Storage real). | ✅ **HECHO** | P0 · 1d |
| **BK-013** | HU-04 y HU-11 | Mapa sin red | Paquete PMTiles local, WebView y visor de respaldo interactivo. Queda la certificación en teléfonos físicos. | 🟡 **EN CURSO** | P0 |
| **BK-014** | HU-04 | Progreso/cuota/cancel | `computeDownloadProgressPercent` + callbacks `bytesWritten`/`bytesExpected`/`progressPercent`/`resumed` + barra de progreso `%`/`MB` + botones `Pausar`/`Cancelar` en `DownloadRouteModal` (pendiente prueba en dispositivo). | ✅ **HECHO** | P1 · 1d |

---

## F2 — Capa usuario: formatos GPS (HU-07/08/06)

| ID | HU | Tarea | Qué cambia | Estado | Pri / Esf |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **BK-020** | HU-07/08 | `trackFormats.ts` dominio puro | Parsers y serializadores GPX 1.1 (`buildGPX11`), `toGeoJSON`, KML, CSV, altimetría y Ramer-Douglas-Peucker. | ✅ **HECHO** | P0 · 3d |
| **BK-021** | HU-07 | `ImportTrackFile` usecase | Importación de archivos GPX/KML/CSV para precargar en el planificador o unirse a una salida. | ✅ **HECHO** | P1 · 1.5d |
| **BK-022** | HU-08 | `ExportTrackFile` usecase | Generación de archivo GPX estándar compatible con Garmin, Wikiloc y Strava. | ✅ **HECHO** | P1 · 1d |
| **BK-023** | HU-06 | Tracking sobre `TrekMap` | `TrackingView` / prepare / resultado usan `TrekMap`. Alerta off-route >50 m migrada a `officialTrail` / `preview` decodificado (pendiente validación en campo). | 🟡 **EN CURSO** | P1 · 2d |

---

## F3 — Firestore y consolidación (transversal)

| ID | HU | Tarea | Qué cambia | Estado | Pri / Esf |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **BK-030** | HU-03/06 | Partir docs gigantes | Catálogo con cursor pagination `limit(20)`; puntos GPS largos permanecen locales y el GPX terminado va a Storage. | ✅ **HECHO** | P0 · 2d |
| **BK-031** | Todas | Alinear tipos↔reglas↔DATABASE.md | `coverImageUrl`, `startPoint`, `endPoint`, `elevationGainM`, `preview`, `artifacts`, `origin`, `accountLogs` y DB nombrada en `storage.rules` sincronizados en código y docs (pendiente deploy Firebase). | ✅ **HECHO** | P0 · 1d |
| **BK-032** | HU-06 | Reintento `unsynced` real | `RetrySyncQueueUseCase` + backoff exponencial (`30s → 60s → 120s → 240s → 600s` cap) persistido en `trekking_activity_sync_retry` (`processSyncQueue` en `useActivityStore`). | ✅ **HECHO** | P1 · 1d |
| **BK-033** | HU-08 | GPS fondo + precisión | Descarte `accuracy > 25 m`, task serializado, watch vivo en unmount (`in_progress`), sin recorte 300 pts sin SQLite y `mode="free"` al reanudar hechos en código. Falta evidencia física en dev-build. | 🟡 **EN CURSO** | P1 · 2d |

---

## F4 — Cierre por HU

| ID | HU | Tarea | Qué cambia | Estado |
| :--- | :--- | :--- | :--- | :---: |
| **BK-040** | HU-03 | Migrar `Detail` a `TrekMap` | `RouteDetailView` + plan/activity/downloads en MapLibre GL. | ✅ **HECHO** |
| **BK-041** | HU-07 | Edición de puntos | Deshacer, vaciar y mover por coordenadas en `PlanForm` y `WaypointEditor`. | ✅ **HECHO** | P1 |
| **BK-042** | HU-02/10 | Password & paginación | Paginación cursor + debounce 300 ms + `writeBatch` + `accountLogs` UI (HU-10) y `ChangePasswordSchema`/`ChangePasswordUseCase`/`ChangePasswordModal` (HU-02) implementados en código *(falta prueba >50 usuarios y dev-build)*. | ✅ **HECHO** |
| **BK-043** | Pruebas | Regresión automática | `npm test` ejecuta 34 programas TypeScript y el arranque web offline. La prueba de conectividad se conserva. | ✅ **HECHO** | P1 |
| **BK-044** | Docs | Actualización de documentación | Sincronización de los 29 Markdown (HU-09, HU-02, Offline V1/V2, Sprints, `DATABASE.md`, enlaces/capturas y resultados `32/32`). | ✅ **HECHO** |

---

## F5 — Validación y Gates de Calidad

| ID | HU | Tarea | Qué cambia | Estado | Pri / Esf |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **BK-050** | Todas | Gate pre-codificación | Declarar HU, criterios y dueño antes de codificar. | ✅ **ACTIVO** | P0 · 0.5d |
| **BK-051** | Todas | Matriz de validación en dispositivo | Expo Go + modo avión en dispositivos físicos de prueba. | 🟡 **EN CURSO** | P0 · 1d |
| **BK-052** | Todas | Reviews obligatorias | `/ui-review` sin blockers + revisión de diff por pares. | 🟡 **EN CURSO** | P0 · 0.5d |
| **BK-053** | Todas | Preguntas de cierre por HU | Validación de correcciones y confirmación física antes de marcar 100%. | ✅ **ACTIVO** | P1 · 0.5d |

---

## F6 — Correcciones de la auditoría del 25 de diciembre

| ID | HU | Tarea | Qué cambia | Estado | Pri |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **BK-060** | HU-04 / Infra | DB nombrada en `storage.rules` + `firebase.json` | `firestore.get(...)` y `firebase.json` apuntan a `ai-studio-trekkingbolivia-1ecbcee3-c0a9-40f1-afd9-79c9d37c0926` (pendiente deploy). | ✅ **HECHO** | P0 |
| **BK-061** | HU-03 | Índice compuesto catálogo | `status ASC + createdAt DESC + __name__ ASC` agregado en `firestore.indexes.json` (pendiente deploy). | ✅ **HECHO** | P0 |
| **BK-062** | HU-08 / HU-06 | Eliminar falso éxito en RAM | Retirado `localGpxCache` de `activityGpxService.ts`; propagación real de errores en `upload`/`exists`/`download`. | ✅ **HECHO** | P0 |
| **BK-063** | HU-06 | `preview` como geometría canónica | `StartActivityUseCase`, desvío >50 m y fallback GPX migrados a `preview`; `App.tsx` valida retorno `boolean` de `startRoute`. | ✅ **HECHO** | P0 |
| **BK-064** | HU-03 / Auth | Bugs QA web y seed | `isGuest`/`exitGuest`/`AuthView` login + `< Volver` + `maxWidth: 520`, `TrekMap.web.tsx` cambios consecutivos `mapTheme`, `RouteDetailCacheRepository.remove` cableado, `RegisterForm`, `Format`, y seeds corregidos (`elevationGainM`: `choro 1250`, `takesi 350`, `valle-animas 270`, `condoriri 300`, `unandes 0` / `18 min`) *(pendiente ejecución QA en vivo de seeds)*. | ✅ **HECHO** | P1 |
| **BK-065** | Seguridad / HU-10 | Endurecer `firestore.rules` | Email admin hardcodeado eliminado (RBAC estricto `role == 'admin'`), PII `users`, anti-autobloqueo/auto-rol, `hasOnly` en artefactos, bloqueo mutación `status` creador, validación rol en usecases admin (pendiente deploy/Emulator). | ✅ **HECHO** | P1 |
| **BK-066** | Clean Arch / Datos | Robustez local y HU-12 | `sha256File` guard EOF, web guard `tileCacheDB`, `storage.ts` strict orden, `photoService` SDK 57 + copia local, `ActivityDetailView` checkpoints/GPX, timers, `ResultView` `canUpdatePlan` + Share HU-09. | ✅ **HECHO** | P1 |

---

## Orden de cierre

1. Revisar reglas, desplegar en el destino autorizado y comprobar Firestore con nombre, Storage, índices, cuentas de prueba y roles.
2. Ejecutar BK-051 en Android y iPhone físicos. Registrar bloqueo, modo avión, consumo, permisos, cámara, recuperación, sincronización y compartir archivos.
3. Completar BK-052 y BK-053 con el equipo. Incorporar evidencias a cada historia sin elevar porcentajes por una prueba de escritorio.
4. Mantener en planificación las funciones externas de V2. Clima, transporte, invitaciones privadas y SOS necesitan definir fuentes, privacidad y alcance operativo.
