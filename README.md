# trekkin-app

Proyecto Expo SDK 57 con **Clean Architecture** — módulos HU-01…HU-08, HU-10, HU-12 y HU-13
implementados en código (ninguna HU al 100% sin matriz física + `/ui-review`; ver
`docs/USER_STORIES.md`). HU-09 = compartir ruta recién grabada (RF-36/RF-37, sin rol moderador).

## Inicio rápido

```bash
npm install
npx expo start --lan        # Expo Go (misma WiFi) / http://localhost:8081 (web)
```

## Estructura

- `src/core/` — dominio puro + **50** casos de uso (`activity, admin, auth, explore, offline, plan, route, share`)
- `src/infrastructure/` — Firebase, `AuthContext`, servicios Firestore/Storage, `location`, `media`, `map`, `share`, `persistence`
- `src/presentation/` — `views/{activity,auth,downloads,explore,profile,record,_template}` (`HomeView.tsx` eliminado), `components/{layout,map,nav,plan,ui}`, `theme.ts` (`AndeanTheme` + `mapPalette`, 0 hex fuera de `theme.ts`)
- `docs/` — `ARCHITECTURE.md`, `BACKLOG.md`, `DATABASE.md`, `DESIGN_RULES.md`, `MODULE_GUIDE.md`, `USER_STORIES.md`
- `firestore.rules` y `storage.rules` — seguridad `users/routes/activities/reviews/accountLogs` + artefactos Storage

## Crear un módulo nuevo

1. Lee `docs/MODULE_GUIDE.md`.
2. Copia `src/presentation/views/_template/` a `src/presentation/views/<modulo>/`.
3. Implementa en orden: dominio → schemas → use cases → servicio → vista → `App.tsx`.

## Comandos

```bash
npm install     # Instala dependencias del proyecto
npm test        # Ejecuta las 32/32 suites en src/tests/ (+ smoke Firestore en vivo en auth_hu1_hu2.test.ts)
npm run lint    # Verificación estricta de TypeScript (0 errores)
npm start       # Inicia Metro Bundler para Expo Go
```

## Configuración Firebase & Firestore

El proyecto se encuentra configurado con Firebase y Cloud Firestore (`ai-studio-trekkingbolivia-1ecbcee3-c0a9-40f1-afd9-79c9d37c0926`):
- `firebase-applet-config.json`: credenciales del proyecto preconfiguradas.
- `src/infrastructure/firebase/config.ts`: inicialización con persistencia nativa en `AsyncStorage`.
- `firestore.rules` y `storage.rules`: reglas activas para `users`, `routes`, `activities`, `reviews`, `accountLogs` y objetos Storage (base nombrada alineada en código; pendiente deploy a Firebase).

## Deploy, seeds y V2 dev-build (Windows PowerShell)

> Diagnóstico de entorno host actual (solo lectura): `node v26.8.2`, `npm 11.19.1`; faltan `firebase`, `java`, `eas`, `adb` y `pmtiles`. `npx expo-doctor`: **20/21** (11 patch mismatches de Expo SDK 57; alinear con `npx expo install --check`).

```powershell
# 1. Reglas e índices (proyecto gen-lang-client-0923763848)
npm install -g firebase-tools; firebase login
firebase deploy --only firestore,storage --project gen-lang-client-0923763848

# 2. Seeds QA (sin passwords hardcodeadas)
$env:SEED_TEST_PASSWORD = "<tu-clave-qa>"; npm run seed:test
$env:SEED_PASSWORD = "<clave-admin-owner>"; npm run seed:routes

# 3. V2 dev-build (EAS cloud recomendado sin JDK/Android SDK local)
npm install -g eas-cli; eas login
eas build --profile development --platform android
```
- Ejecuta `npm test` para verificar la conectividad con Firestore y la validez de los casos de uso de autenticación.
