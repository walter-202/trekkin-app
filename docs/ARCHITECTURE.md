# trekkin-app — Arquitectura (Clean Architecture + Expo SDK 58)

Módulos vivos **HU-01…HU-08, HU-10, HU-12 y HU-13**.
HU-09 = **compartir ruta recién grabada** (RF-36/RF-37; sin rol moderador). HU-11 = certificación física de mapas sin conexión pendiente.
Mapas: un solo `<TrekMap />` (MapLibre GL). Detalle en `docs/plan/plan_mapas_on_offline.md`.

## 1. Capas y regla de dependencias

```
src/
  core/                    ← DOMINIO + APLICACIÓN (puro, sin Firebase/React)
    domain/
      types.ts             ← entidades (UserProfile, UserRole, RouteModel…)
      auth.schemas.ts      ← validaciones zod HU-01/HU-02 (fuente de verdad)
    application/
      auth/
        RegisterUser.usecase.ts
        LoginUser.usecase.ts
        LogoutUser.usecase.ts
  infrastructure/          ← ADAPTADORES (único lugar con Firebase/AsyncStorage)
    firebase/config.ts     ← init Firebase (Auth + Firestore)
    auth/AuthContext.tsx   ← adapter: ejecuta los use cases + sesión en vivo
    database/
      userProfileService.ts   ← CRUD `users` (HU-01/HU-02)
      firestoreErrors.ts
    persistence/storage.ts ← AsyncStorage + caché en memoria (sesión persistente)
  presentation/            ← UI (React Native, sin `firebase/*` directo)
    theme.ts               ← AndeanTheme (colores/espaciados)
    theme.ts                  ← AndeanTheme + mapPalette (0 hex fuera de theme.ts)
    components/{layout,map,nav,plan,ui}/
    views/auth/AuthView.tsx   ← formulario HU-01/HU-02 (DESIGN_RULES §3.A; default login)
    views/explore/ExploreView.tsx ← entrada principal del Gate (catálogo + HU-13 filtros + detalle)
    views/_template/ModuleTemplateView.tsx ← plantilla de módulo nuevo (`HomeView.tsx` eliminado)
```

**Regla de oro:** las dependencias apuntan hacia adentro.

- `presentation` → `infrastructure` (hooks) → `core/application` → `core/domain`.
- **Prohibido:** importar `firebase/*` en `presentation` o en `core`.
- **Prohibido:** importar `react-native` en `core`.

## 2. Flujos implementados

### HU-01 Registrar Cuenta

`AuthView` → `RegisterForm` (Zod) → `AuthContext.register(args)` → `RegisterUserUseCase(args, ports)`
→ valida `RegisterSchema` → `createUserWithEmailAndPassword` → `userProfileService.createUserProfile({role:'user'})`
→ `signOut` (sin auto-sesión) → mensaje de éxito → `AuthView` cambia a modo login (HU-02).

### HU-02 Login / Logout

`AuthView` → `LoginForm` (Zod) → `AuthContext.login()` → `LoginUserUseCase` → valida `LoginSchema`
→ `signInWithEmailAndPassword` → `getUserProfile(uid)` (sincroniza **rol RBAC** desde Firestore,
bloquea si `isBlocked`) → guarda sesión → Gate regresa a `ExploreView` o a la pantalla solicitada (`AuthContext.logout()` → `LogoutUserUseCase`).
`onAuthStateChanged` + `subscribeToUserProfile` mantienen la sesión en vivo.
Sin sesión, las pantallas protegidas abren `AuthView`. *(Corregido en código — pendiente Expo Go/Emulator: limpieza de sesión local cuando `user === null`, guardia web-only + chequeo `isBlocked` en `loginWithGoogle`, propagación de errores en `updateProfile`, y alineación estricta de `EditProfile` a `displayName`/`username`.)*

### Guest (HU-03 — entrada pública)

`App.tsx` arranca directamente en `ExploreView` (catálogo + detalle públicos). Desde `AuthView`
(“Explorar como invitado”) se llama `continueAsGuest()` y se regresa a `ExploreView` sin sesión;
`exitGuest()` abre acceso. *(Corregido y verificado en web: `isGuest`/`exitGuest` en `App.tsx`, botón `< Volver` en modo login, apertura de `AuthView` en modo login por defecto y `maxWidth: 520` centrado en desktop.)*

## 3. Dónde va cada HU

| HU | Vista | Servicio | Dominio |
|---|---|---|---|
| HU-03 Explorar rutas | `views/explore/` + `components/map/TrekMap` | `database/routeService.ts` + `map/mapStyle.ts` | `domain/route.schemas.ts`, `geoBounds.ts` |
| HU-04 Offline | `views/downloads/` | `persistence/tileCacheDB.ts` + `mapPackFormats.ts` (manifiesto binario GPX + PMTiles, reemplazo atómico) | `domain/offline.ts`, `mapPackFormats.ts` |
| HU-05 Compartir | modal en explore | `share/shareService.ts` | `share.schemas.ts` |
| HU-06 Actividad GPS | `views/activity/` + `TrekMap` | `activityService.ts`, `locationService.ts` | `activity.schemas.ts` |
| HU-07/08 Planificar + Grabar | `views/record/` + `TrekMap` | `expo-location` + routeService | `plan.ts`, `calculations.ts`, `trackFormats.ts` |
| HU-09 Compartir ruta recién grabada | `views/activity/ResultView.tsx` + `ShareModal` | `share/shareService.ts` | `share.schemas.ts` |
| HU-10 Usuarios y roles | `views/profile/` + `hasRole(['admin'])` | `userProfileService` (`writeBatch` atómico) + `accountLogService` (`listAccountLogs`) | `userManagement.schemas.ts`, `UserRole` |
| HU-12 Fotos en grabación | `AddCheckpointModal` + `ActivityDetailView` | `media/photoService.ts` | `Checkpoint` en `types.ts` |
| HU-13 Filtros avanzados | `ExploreView.tsx` (`Filtros`: distancia + duración) | `SearchRoutes.usecase.ts` | `route.schemas.ts` (`RouteDistanceRange`, `RouteDurationRange`) |

(Roles vigentes: `user` | `admin`; sin rol moderador. HU-09 cubre compartir ruta recién grabada, RF-36/RF-37.)

### Offline y GPS: límites verificados (T9 + auditoría `0ea1829`)

- No existe caché raster por tesela: se retiraron `tileCache.ts`, `offlineMaps.ts`, `tileRegistry.ts`, `PlanMap.tsx` y los PNG preempaquetados. Ningún flujo persiste ni descarga data-URIs PNG.
- La ruta canónica de mapa es `TrekMap`. Las descargas usan `tileCacheDB` únicamente como nombre histórico del repositorio binario: guarda archivos GPX/PMTiles y un manifiesto v2 en AsyncStorage; no guarda puntos ni bytes binarios en Firestore. En **V1 (WebView)** el runtime JS/CSS (`maplibre-gl`, `pmtiles.js`) aún se descarga desde `https://unpkg.com` (`mapStyle.ts:8-13`), por lo que el mapa base vectorial real en modo avión en frío queda como objetivo de **V2** (`@maplibre/maplibre-react-native` dev-build; `expo-dev-client` ya instalado).
- **Correcciones P0/P1 aplicadas y verificadas en suites (`32/32`):** eliminado fallback silencioso en RAM (`localGpxCache`) de `activityGpxService.ts`, eliminado truncado a 300 puntos sin SQLite en `useActivityStore.ts`, retirado `stopWatch()` en unmount de `TrackingView.tsx`, migrados `StartActivityUseCase` / desvío a `preview`, alineados `storage.rules` + `firebase.json` a la base nombrada e índice compuesto en `firestore.indexes.json` *(pendiente deploy / Emulator / Expo Go / dispositivo físico)*.
- El task de background GPS está configurado con Expo Location/Task Manager y delega al almacenamiento SQLite serializado. La ejecución real con pantalla apagada, app terminada y endurance aún requiere Android/iOS físico.
- La [matriz de evidencia](VALIDACION_NATIVA.md) distingue las pruebas web y los emuladores de las comprobaciones en teléfonos.

`firestore.rules` y `storage.rules` cubren `users/routes/activities/reviews/accountLogs` y artefactos Storage (base nombrada y hardening aplicados en código; pendiente deploy a Firebase).

### V1.1 y V2 parcial

- `fieldInsights.ts` calcula el perfil, la estimación de esfuerzo, la alerta, el equipo y el progreso sin importar componentes de interfaz ni SDK. `components/field` presenta los resultados en la ficha, el editor y el historial.
- `draftVersion.ts` valida el estado, el propietario y la revisión. Los casos de planificación confirman la revisión local después de la transacción. `usePlanStore` ordena las escrituras locales. `ResolveDraft` permite copiar, recuperar del servidor o continuar editando.
- `routeReport.ts` valida la entrada. `routeReports.ts` encapsula los accesos a Firebase. `ReportRoute` y `ReportInbox` separan la notificación del usuario y la revisión administrativa. El contrato está en [DATABASE.md](DATABASE.md).
- `ActionSurface` comunica en la web los estados de las casillas, la expansión, la selección y las operaciones en curso. `FieldSheet` reutiliza el diálogo con movimiento reducido.

## 4. Convenciones

- Nombres: `XxxView.tsx` (vistas), `XxxModal.tsx` (modales), `xxxService.ts`,
  `Xxx.usecase.ts`, `xxx.schemas.ts`, `useXxxStore.ts`.
- Estilos: `StyleSheet` + `AndeanTheme`; respetar `docs/DESIGN_RULES.md`.
- Validación siempre con **zod en dominio**, nunca solo en el formulario.
- Campos nuevos: tipo (`core/domain`) → regla (`firestore.rules`) → tabla (`docs/DATABASE.md`).
  Sin excepciones (anti-duplicación).
- Errores de Firestore centralizados en `firestoreErrors.ts`.
- Sesión bajo la clave `trekkin_auth_user`.
