# trekkin-app — Base de datos no relacional (Firestore + Auth)

Fuente de verdad triple: `src/core/domain/types.ts` (tipos) + `firestore.rules`
(validación exigible) + este doc (contrato legible para el informe).
**Regla anti-duplicación:** todo campo nuevo se agrega en los tres a la vez
(tipo → regla → esta tabla). Nada de campos “solo en código” ni “solo en consola”.

- Proyecto: `gen-lang-client-0923763848` · DB: `ai-studio-trekkingbolivia-1ecbcee3-c0a9-40f1-afd9-79c9d37c0926`
  (nombrada; no es `(default)`). Reglas e índices se despliegan con
  `firebase deploy --only firestore,storage` (ver `firebase.json`, ya con `"database"` explícito, y `storage.rules` apuntando a `/databases/ai-studio-trekkingbolivia-1ecbcee3-c0a9-40f1-afd9-79c9d37c0926/` — `BK-060` corregido en código, pendiente deploy).
- Clave de sesión local (NO es colección): `trekkin_auth_user` en AsyncStorage.

## Diagrama (colecciones y referencias)

```
users 1 ─── * routes       (routes.creatorId → users.uid)
users 1 ─── * activities   (activities.userId → users.uid)
routes 1 ── * activities   (activities.routeId → routes.id)
routes 1 ── * routeReports (routeId → routes.id, reporterId y closedBy → users.uid)
routes 1 ── * reviews      (reviews.routeId → routes.id, solo admin)
users 1 ─── * accountLogs  (userId, actorId → users.uid, solo admin, inmutable)
```

## Firebase Auth (gestionado por Firebase, no es colección)

| Campo | Tipo | Nota |
|---|---|---|
| `uid` | string | PK. Se copia a `users/{uid}` (mismo id de documento). |
| `email` | string | Único. Login HU-01/02. |
| contraseña | hash | Solo Firebase la conoce; nunca se guarda en Firestore. |
| `emailVerified`, proveedores, metadata | — | Gestionados por Firebase. |

## `users/{uid}` — perfiles (HU-01/02/10)

Roles vigentes: `user`, `admin` (sin rol moderador; HU-09 = compartir ruta recién grabada).

| Campo | Tipo | Requerido | Límite/nota |
|---|---|---|---|
| `uid` | string | ✅ | = id del doc y `auth.uid`. |
| `email` | string | ✅ | ≤ 200. |
| `displayName` | string | ✅ | 1–150 (nombre completo HU-01). |
| `role` | enum | ✅ | `user` \| `admin`. Crear con `admin` solo si ya eres admin. |
| `isBlocked` | boolean | ✅ | `false` al crear. Bloquea login (HU-02/HU-10). |
| `createdAt` | number | ✅ | Timestamp ms. |
| `username` | string | — | ≤ 80, sin `@` (se normaliza en dominio). |
| `avatarUrl` | string | — | ≤ 500. |
| `summitsCount` | number | — | ≥ 0 (default 0). |
| `gpsAccuracy` | string | — | ≤ 80 (ej. `±2.4m Preciso`). |

Campos legacy/opcionales presentes solo en `src/core/domain/types.ts:203-208` (fuera del alcance editable de HU-02; excluidos de `UpdateProfileSchema`, `UpdateUserProfileUseCase` y `firestore.rules:46-55,196`): `bio`, `bloodType`, `emergencyContact`, `totalDistanceKm`, `recordedRoutesCount`, `themePreference`.

Reglas: crear = dueño (`auth.uid == userId`) + válido + rol `user` (o admin) + `isBlocked:false`.
Actualizar dueño: solo `displayName, username, avatarUrl, summitsCount, gpsAccuracy`
(rol/bloqueo solo admin). Borrar: solo admin. *(Hardening `BK-065` aplicado en código: email admin hardcodeado eliminado — RBAC estricto `users/{uid}.role == 'admin'`, lectura PII `get` solo dueño/admin y `list` solo admin, anti-autobloqueo/auto-rol incluso para admin; pendiente deploy/Emulator.)*

## `routes/{routeId}` — rutas (HU-03…HU-08)

| Campo | Tipo | Requerido | Límite/nota |
|---|---|---|---|
| `id` | string | ✅ | = id del doc, `^[a-zA-Z0-9_-]+$` ≤ 128. |
| `title` | string | ✅ | 1–200. |
| `difficulty` | enum | ✅ | `facil` \| `moderado` \| `dificil` \| `experto`. |
| `status` | enum | ✅ | `draft` \| `in_review` \| `published` \| `rejected`. Crear: solo `draft`/`in_review`. |
| `creatorId` | string | ✅ | = `auth.uid` del creador, inmutable. |
| `distanceKm` | number | ✅ | ≥ 0. |
| `description` | string | — | ≤ 5000. |
| `region` | string | — | ≤ 150. |
| `startPoint` / `endPoint` | map | — | `{name, lat, lng, altitude?}` (validado en `firestore.rules`, `BK-031`). |
| `durationMinutes` | number | — | ≥ 0. |
| `elevationGainM` | number | — | Opcional ≥ 0 (validado en `firestore.rules`, `BK-031`). |
| `modality` | enum | — | `solo` \| `acompañado`. |
| `isPrivate` | boolean | — | |
| `creatorName` | string | — | ≤ 150 (desnormalizado para catálogo). |
| `preview` | map | ✅ si `published` | `isValidRoutePreview`: `{version:1, encoding:'polyline6', polyline(≤4096), pointCount(2–200), bbox}`. Geometría pública canónica. |
| `artifacts` | map | ✅ si `published` | `isValidRouteArtifacts`: `{version, gpx, pmtiles}`; ambos `status:'uploaded'` y misma versión si `published`. Rutas canónicas `routes/{routeId}/v{version}/{route.gpx|basemap.pmtiles}`. |
| `waypoints` | list | — | ≤ 5000 `{lat, lng, altitude?, timestamp?}`. **Prohibido en `status == 'published'`** (`!('waypoints' in data)` en `firestore.rules:84`). Solo borradores/legacy. |
| `checkpoints` | list | — | ≤ 100 (ver subtabla). |
| `photos` | list | — | ≤ 50 URLs. |
| `coverImageUrl` | string | — | ≤ 2048 URL HTTPS de portada (validada en `route.schemas.ts` y `firestore.rules`, `BK-031`). |
| `moderationNotes` | string | — | ≤ 2000 (notas de revisión del admin). |
| `reviewedBy` / `reviewedAt` | string / number | — | ≤ 150 / timestamp ms. |
| `createdAt` / `updatedAt` | number | — | Timestamps ms. |
| `isOfflineCached` / `estimatedOfflineSizeMB` | bool / number | — | Flags cliente HU-04 (validación opcional agregada en `firestore.rules`, `BK-031`). |

Checkpoint: `{id, name, category, lat, lng, notes?, photoUrl?, createdAt}`.
`category`: `agua` \| `camping` \| `peligro` \| `vista` \| `descanso` \| `flora_fauna` \| `refugio`.

Reglas: leer lista/detalle = publicado, o dueño/admin. Crear = dueño + válido + `draft`/`in_review`.
Actualizar = dueño (mismos `id`/`creatorId`, keys permitidas) o admin. Borrar = dueño en `draft` o admin.
*(Hardening `BK-065` aplicado en código: creador solo puede actualizar mientras `existing().status in ['draft', 'rejected']` hacia `['draft', 'in_review']`, y `isValidRouteArtifact` exige `hasAll`/`hasOnly` + `downloadUrl` HTTPS ≤ 2048; pendiente deploy/Emulator.)*
Índices compuestos (`firestore.indexes.json` — pendiente deploy a Firestore):
- `creatorId ASC + status ASC + updatedAt DESC` (usado por `DraftsView`).
- `status ASC + createdAt DESC + __name__ ASC` (usado por `routeService.ts:63-74` para catálogo publicado; **ya incluido en `firestore.indexes.json`**, `BK-061` corregido en código).

## Borradores con edición simultánea · HU-07

El documento remoto sigue usando `routes/{id}`, `status = draft`, `creatorId` y `updatedAt` numérico en milisegundos. La copia local guarda `remoteUpdatedAt` como revisión confirmada. Ese campo es exclusivo del dispositivo, al igual que `hasEdits`, `pendingCreate` y la confirmación del punto de partida.

- El alta lee por transacción la ausencia del ID generado. La regla de lectura de un documento inexistente solo se aplica a cuentas autenticadas e identificadores de borrador con el patrón generado por la app. La lectura de documentos existentes mantiene su comprobación de acceso.
- Antes de actualizar un plan, confirmar el inicio, marcarlo listo o enviar un trazado a revisión, la transacción comprueba el propietario, el estado y la revisión. Ante una edición concurrente se detiene la escritura. El editor ofrece duplicar con otro ID o recuperar la versión actual del servidor. La copia exige confirmar nuevamente el inicio.
- En los clientes actualizados, el nuevo valor de revisión supera al confirmado aunque el reloj local vaya atrasado. Es un mecanismo de concurrencia de la aplicación, no un bloqueo de clientes antiguos. Los borradores antiguos sin revisión confirmada siguen admitiendo lectura y pueden requerir resolver una discrepancia en el siguiente guardado.
- Las alturas de inicio, fin y puntos intermedios son opcionales en metros. La lista de equipo usa una clave local con la cuenta y el ID de ruta. El progreso se calcula sobre el historial disponible. Ninguna de estas dos funciones crea una colección.

## `routeReports/{reportId}` · HU-03 y HU-10

Entrada validada en `src/core/domain/routeReport.ts`. El servicio `src/infrastructure/database/routeReports.ts` usa un ID automático y transacciones. Es una bandeja privada de avisos sobre fichas publicadas. Es independiente de `reviews` y de la aprobación editorial de rutas.

| Campo | Formato y origen |
| --- | --- |
| `routeId`, `title` | ID de la ruta publicada y título leídos al crear el aviso |
| `reporterId` | UID autenticado del remitente con cuenta activa |
| `kind` | `trail`, `access`, `details` u `other` |
| `note` | Texto recortado de 6 a 500 caracteres, sin adjuntos |
| `status`, `createdAt` | Estado inicial `open` y hora del servidor |
| `closedBy`, `closedAt` | Se incorporan al pasar a `closed`, con el UID administrador y la hora del servidor |

Solo una cuenta administradora activa puede consultar reportes y cerrar uno abierto. El cierre conserva el contenido del aviso. La bandeja consulta hasta 25 abiertos y vuelve a consultar tras cada cierre. La aplicación no realiza borrados ni modifica el documento de la ruta al revisar el aviso.

### Activación en el entorno de destino

Se comprobó el flujo en el emulador local. Las reglas de esta rama son un prototipo pendiente de revisión y despliegue. Verificar el acceso por rol en un entorno de prueba con la base nombrada antes de distribuir el cliente, incluyendo la creación de borradores con altitud, los avisos y el acceso al GPX privado en Storage. No se necesitan cambios retroactivos en rutas sin altitud.


<details>
<summary>Nota de revisión de las reglas de Firestore</summary>

I've set up prototype Security Rules to keep the data in Firestore safe. They are designed to be secure for reports on published routes by checking the sender, restricting reads and closures to active administrators, and preserving the original report. However, you should review and verify them before broadly sharing your app. If you'd like, I can help you harden these rules.

</details>

## `activities/{activityId}` — historial GPS (HU-06)

| Campo | Tipo | Requerido | Límite/nota |
|---|---|---|---|
| `id` | string | ✅ | = id del doc ≤ 128. |
| `userId` | string | ✅ | = `auth.uid`, inmutable. |
| `userName` | string | — | Desnormalizado. |
| `routeId` / `routeTitle` | string | ✅ / — | `routeId` ≤ 128. |
| `status` | enum | ✅ | `in_progress` \| `paused` \| `completed` \| `incomplete`. |
| `startedAt` / `finishedAt` | number | — | Requerido en tipo TS; reglas no lo exigen. |
| `distanceCoveredKm` | number | ✅ | ≥ 0. |
| `remainingDistanceKm` / `durationSeconds` | number | — | |
| `recordedPoints` | — | — | **Local-only** (SQLite/AsyncStorage); never written to Firestore. |
| `completedCheckpoints` | list | — | Ids de checkpoints. |
| `checkpoints` | list | — | Paradas oficiales + manuales (HU-12, ≤ 100, ver subtabla Checkpoint); `photoUrl` solo URI local del dispositivo. |
| `isSynced` | boolean | — | |
| `createdAt` | number | — | |
| `origin` | enum | — | `'route' \| 'plan' \| 'free'` (validado en `types.ts:187` y `firestore.rules`, `BK-031`). |
| `gpx` | map | — | `{storagePath, fileName, mimeType, byteSize?, sha256?, status, updatedAt, error?}`; metadata only. |

Reglas: todo exige dueño (`userId == auth.uid`); borrar = dueño o admin.

No existe una subcolección `points`: los puntos completos permanecen locales y el
GPX terminado se guarda como bytes privados en Firebase Storage bajo
`users/{uid}/activities/{activityId}/activity.gpx`. Firestore conserva únicamente
el estado y metadatos del artefacto (`pending`, `uploading`, `uploaded` o `failed`).
*(`BK-062` corregido en código: se eliminó el fallback en RAM `localGpxCache` de `activityGpxService.ts`; `upload`/`download`/`exists` propagan errores reales de Storage.)*

## `reviews/{reviewId}` — auditoría admin (sin rol moderador)

| Campo | Tipo | Requerido | Nota |
|---|---|---|---|
| `id` | string | ✅ | = id del doc ≤ 128. |
| `routeId` | string | ✅ | ≤ 128. |
| `reviewerId` | string | ✅ | = `auth.uid` del admin que revisa. |
| `status` | enum | ✅ | `approved` \| `rejected`. |
| `observations` | string | — | ≤ 2000. |
| `reviewedAt` | number | — | Timestamp ms. |

Reglas: leer = con sesión (`firestore.rules:255`); crear/actualizar = admin; borrar = admin. *(Revisar exposición de observaciones a no-admin en endurecimiento de reglas.)*

## `accountLogs/{logId}` — bitácora admin (HU-10)

| Campo | Tipo | Requerido | Límite/nota |
|---|---|---|---|
| `id` | string | ✅ | = id del doc ≤ 128 (`isValidId`). |
| `userId` | string | ✅ | ≤ 128 (usuario afectado). |
| `action` | enum | ✅ | `block` \| `unblock` \| `role_change`. |
| `actorId` | string | ✅ | ≤ 128, `== request.auth.uid`. |
| `actorName` | string | — | ≤ 150. |
| `previousRole` / `newRole` | enum | — | `user` \| `admin`. |
| `createdAt` | number | ✅ | Timestamp ms. |

Reglas (`firestore.rules:267-275`): `get, list, create` = solo admin (`actorId == auth.uid`); `update, delete` = `false` (inmutable). *(Escritura atómica vía `writeBatch` en `userProfileService.applyAdminUserMutationWithLog` + lectura UI `"Historial de auditoría"` vía `accountLogService.listAccountLogs` implementadas en `UserDetailView`.)*

## Reglas de Firebase Storage (`storage.rules`)

| Ruta | Lectura | Escritura | Límite / MIME |
|---|---|---|---|
| `users/{userId}/activities/{activityId}/activity.gpx` | `isOwner(userId)` | `isOwner(userId)` (delete dueño) | ≤ 10 MB · `application/gpx+xml` |
| `routes/{routeId}/v{version}/{route.gpx\|basemap.pmtiles}` | autenticado si `status == 'published'` (y no privada salvo creador/admin) | `isAdmin()` (`version` `^[1-9][0-9]*$`) | ≤ 500 MB · `application/gpx+xml` \| `application/vnd.pmtiles` |

*(`BK-060` corregido en código: `storage.rules` ya consulta `/databases/ai-studio-trekkingbolivia-1ecbcee3-c0a9-40f1-afd9-79c9d37c0926/` y eliminó el bypass por email hardcodeado; pendiente deploy a Firebase.)*

## Estado de entorno / semillas QA (`scripts/seed-routes-propuesta.mjs`)

- `elevationGainM` corregido en las 5 rutas seed: `route-choro: 1250` (`4,850→1,250 msnm`, ~3,600 m descenso neto / ~1,250 m ascenso acumulado), `route-takesi: 350`, `route-valle-animas: 270`, `route-condoriri: 300`, `route-unandes-ucb-obrajes: 0` (`3,640→3,580 msnm`, `durationMinutes: 18`). Checkpoints solapan `startPoint`/`endPoint` en `choro` (1), `condoriri` (2) y `unandes` (2) por diseño de hitos reales.
- Host Windows actual: faltan CLIs `firebase`, `java`, `eas`, `adb`, `pmtiles` (`firebase deploy`, seeds y Emulator no ejecutados aún).
