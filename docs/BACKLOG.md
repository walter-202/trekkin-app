# trekkin-app — Backlog Técnico Priorizado (Actualizado 2026-12-25)

> Trazabilidad: cada tarea cuelga de una HU de `USER_STORIES.md`.
> Convención: `BK-###` + HU + prioridad P0 (bloqueante) → P3 (pulido).
> Estado: ✅ **HECHO** · 🟡 **EN CURSO** · ⏳ **PENDIENTE** · 🔄 **V2 NATIVO**.

---

## 📊 Resumen Ejecutivo del Backlog

- **Tareas Completadas en código (`50` use cases, `0` hex fuera de `theme.ts`, `HomeView.tsx` eliminado):** `BK-002`, `BK-003`, `BK-004`, `BK-010`, `BK-011`, `BK-012`, `BK-014`, `BK-020`, `BK-021`, `BK-022`, `BK-030`, `BK-031`, `BK-032`, `BK-040`, `BK-041`, `BK-042`, `BK-043`, `BK-044`, `BK-060`…`BK-066` *(pendiente deploy Firebase / seeds en vivo / Emulator / Expo Go / dispositivo físico según corresponda)*.
- **Bloqueadores de entorno / próximos gates (verificación host Windows):**
  1. CLIs faltantes en esta máquina: `firebase`, `java`, `eas`, `adb`, `pmtiles` (`node v26.8.2`, `npm 11.19.1`, sin Android SDK local).
  2. `npx expo-doctor`: **20/21** — 11 patch mismatches de Expo SDK 57 (`npx expo install --check` recomendado antes de `eas build`).
  3. **Siguientes gates:** deploy `firestore,storage`, seeds QA en vivo (`seed-routes-propuesta.mjs` ya con `elevationGainM` corregido), prueba física Expo Go + dev-build background + **V2** offline nativo (`@maplibre/maplibre-react-native`, `expo-dev-client` instalado) + Firebase Emulator + `/ui-review`.

---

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
| **BK-013** | HU-04 | Modo avión en mapa | **V1 WebView** aún descarga `maplibre-gl`/`pmtiles.js` desde `unpkg.com` y `OfflineRouteDetailView.tsx:32` corta a los 3 s al SVG neutral; mapa base vectorial real en modo avión en frío = **V2 dev-build** (`@maplibre/maplibre-react-native`). | 🔄 **V2 / EN CURSO** | P1 · 1d |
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
| **BK-041** | HU-07 | Undo/clear/drag en editor | `undoLastWaypoint`, `clearWaypoints` (confirmación inline) y `moveWaypoint` (`N/S/E/O` + lat/lng inline) en `usePlanStore`, `CreateRouteView` y `PlanEditorView`. | ✅ **HECHO** |
| **BK-042** | HU-02/10 | Password & paginación | Paginación cursor + debounce 300 ms + `writeBatch` + `accountLogs` UI (HU-10) y `ChangePasswordSchema`/`ChangePasswordUseCase`/`ChangePasswordModal` (HU-02) implementados en código *(falta prueba >50 usuarios y dev-build)*. | ✅ **HECHO** |
| **BK-043** | Suites | Suites automáticas completas | `npm test` ejecuta **32/32** suites en `src/tests/` (incluye smoke Firestore en `auth_hu1_hu2.test.ts`). No sustituyen dispositivo ni Emulator. | ✅ **HECHO** |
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

## F6 — Correcciones críticas QA y auditoría (código verificado `32/32`; pendiente deploy / dispositivo)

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

## 🎯 Próximo Orden Sugerido para los Agentes y Devs

```
1. Verificar P0/P1 (BK-060…BK-066): lint + 32 suites + QA web localhost
2. Matriz física HU-03…HU-10/12 (Expo Go Android/iOS + dev-build background + V2 offline nativo)
3. Firebase Emulator y Storage real para reglas/sincronización
4. BK-041 (HU-07: Undo/clear en pantalla de planificación) + BK-051/052 (UI review, share sheet)
```
