# AGENTS.md — Trekkin App (Expo SDK 58 + React Native)

> Instrucciones canónicas para agentes OpenCode. Alcance del repo: **HU-01…HU-08, HU-10, HU-12 y HU-13 implementadas en código (parciales según `docs/USER_STORIES.md`, ninguna al 100%); HU-09 = compartir ruta recién grabada (RF-36/37, sin rol moderador); HU-11 en roadmap (V2 nativo)**.
> Stack: `expo@^58.0.0` · `react-native@0.88.2` · `react@19.3.0` · `typescript@~6.0.3` strict · Zustand `5.1.1` + AsyncStorage `2.2.0` · Firebase `13.5.1` · Zod `4.6.7` · `expo-location` + MapLibre GL `5.24.2` (`TrekMap`, HU-03…HU-08).

## Comandos (usar en este orden)

```bash
npm start          # Metro Bundler interactivo
npm run android    # Android (emulador / dispositivo)
npm run ios        # iOS (solo macOS)
npm run web        # Web (Metro)
npm run lint       # tsc --noEmit — debe quedar en 0 errores
npx expo-doctor    # Salud Expo SDK 57 — antes de tocar app.json/deps nativas/permisos
```

Verificación mínima antes de dar por terminada una tarea: `npm run lint` + `npm test` + prueba en Expo Go del flujo tocado. Si tocaste `app.json`, deps nativas o permisos → suma `npx expo-doctor`. (`npm test` ejecuta las **32/32** suites en `src/tests/`, incluido el smoke de Firestore en vivo de `auth_hu1_hu2.test.ts`.)

## Arquitectura (Clean Architecture + puertos — respetar capas)

```
src/
├── core/
│   ├── domain/            # 100% TS puro, SIN imports de react-native/expo/firebase. types.ts, *.schemas.ts (Zod), routePreview, offline, trackFormats, geoBounds
│   └── application/       # 50 casos de uso puros con puertos inyectados (activity, admin, auth, explore, offline, plan, route, share)
├── infrastructure/
│   ├── auth/              # AuthContext (adapta Firebase → usecases) + RBAC (user | admin, sin rol moderador)
│   ├── database/          # *Service (Firestore/Storage) + sanitizeDoc + firestoreErrors
│   ├── firebase/          # config.ts — único lugar que inicializa Firebase
│   ├── location/          # locationService.ts + backgroundLocationTask.ts
│   ├── map/               # mapStyle.ts (OpenFreeMap) + mapBridge.ts + bundledPmtiles.ts
│   ├── media/             # photoService.ts (HU-12)
│   ├── persistence/       # storage.ts, tileCacheDB.ts, routeDetailCache.ts, activityTrackDb.ts, useActivityStore.ts, usePlanStore.ts
│   └── share/             # shareService.ts (HU-05 / HU-09)
└── presentation/
    ├── theme.ts           # AndeanTheme (+ mapPalette) — ÚNICA fuente de color/espaciado/tipo. 0 literales hex fuera de theme.ts
    ├── components/        # layout, map, nav, plan, ui (nombres canónicos, sin prefijo Native*)
    └── views/             # activity, auth, downloads, explore, profile, record, _template/ (HomeView.tsx eliminado)
docs/                      # Raíz del repo: ARCHITECTURE.md, BACKLOG.md, DATABASE.md, DESIGN_RULES.md, MODULE_GUIDE.md, USER_STORIES.md (ninguna HU al 100%)
```

Reglas de dependencia: `presentation → infrastructure → core/{application,domain}`. `core` nunca importa RN/Expo/Firebase. Validación solo con Zod (`core/domain/*.schemas.ts`). `App.tsx` trae el `Gate`: entrada pública por defecto → `ExploreView` (con sesión o visitante); acciones protegidas abren `AuthView`. Estado global en store Zustand; nada de `localStorage`/`window`/`document` en código de producto nativo (deuda técnica revisada: polyfills scaffold en `index.ts:2-21`, no retirar sin smoke test Hermes/Expo Go).

**Componentización (detalle en `CLEAN_ARCH_RULES.md`):** vistas delgadas que componen (~150 líneas), forms de feature colocalizados (`views/<feature>/`), primitivas reusables compartidas vía `index.ts` (Regla de Tres). **Prohibido el prefijo `Native*`**: un concepto = un nombre canónico (`AuthView`, `Button`); la plataforma la da la carpeta. Antes de crear un componente: reusar → grep → extraer.

## Convenciones obligatorias

- **Expo managed workflow. NO eject.** Módulos nativos solo vía Expo Modules API o config plugins.
- **UI 100% nativa:** `View/Text/Pressable/TextInput/FlatList` + `StyleSheet` con `AndeanTheme`.
- **Seguro por defecto:** `expo-location` solo en contexto con justificación (HU-07 confirma el punto
  inicial real; HU-08 lo usa en la grabación GPS). RBAC vigente: `user`, `admin` (sin rol moderador;
  HU-09 corresponde a **compartir ruta recién grabada**, RF-36/RF-37); fallbacks locales de auth SOLO
  ante error de red (`isNetworkError`), nunca ante credencial inválida.
- **Estilo código:** TypeScript strict, `import type` para tipos, casos de uso puros con puertos, componentes pequeños, nombres en inglés para código y props.
- **Repo vivo (multi-dev):** el otro dev avanza HU-03… en paralelo y el repo se actualiza
  constantemente. Antes de codificar: `git pull --ff-only`, revisa `git status` y
  `git log --oneline -10`, y haz `grep` de lo que necesites — **reutiliza código antes de
  recrearlo**. Si otro módulo ya resolvió tu necesidad (servicio, vista, primitiva), úsalo.
- **Commits:** pequeños y entendibles, sin secretos (`.env` jamás se commitea; ver `.env.example`).

## Protocolo HU (obligatorio — anti-rehacer tareas)

Antes de codificar CUALQUIER tarea ligada a una HU:

1. Lee la sección correspondiente en `docs/USER_STORIES.md` (criterios + evidencia).
2. Contrasta doc vs código real (2 min): ¿los archivos de evidencia existen? ¿los criterios se cumplen?
3. **Si el doc está desactualizado o el criterio es ambiguo → PREGUNTA al usuario antes de codificar** (tool `question`). Nunca re-hagas ni re-interpretes en silencio.
4. Al terminar: actualiza la evidencia en `docs/USER_STORIES.md` en el mismo commit del cambio.

Regla de oro: doc desactualizado = tarea bloqueada hasta confirmar.
Regla de validación: se declara siempre el % (90% por defecto; 100% solo con matriz Expo Go
completa + `/ui-review` sin blockers + OK del usuario).

## Arranque automático de sesión (obligatorio — los devs no gestionan sesiones)

Al iniciar CUALQUIER sesión de trabajo, el agente hace esto solo, sin que se lo pidan:

1. **Declara la HU**: pregunta en qué HU trabaja el dev (tool `question`) y verifícala
   contra rama (`git branch --show-current`) y dueño en `docs/USER_STORIES.md`. Di en voz
   alta: “Estamos en HU-0X (dueño Y)”.
2. **Pide los criterios pegados** si la sección está en scaffold o desactualizada.
   Sin criterios pegados no hay Fase 1.
3. **Ejecuta `/hu-checklist HU-0X`** sin saltar fases (planificar → codificar un agente →
   validar con evidencia → cerrar). Las fases son secuenciales y obligatorias.
4. **Pide reviews sí o sí** antes de cerrar: validación en dispositivo, correcciones
   encontradas y revisión humana del diff por un dev. Con correcciones → se vuelve a Fase 2.

Comando del equipo para ejecutar HUs: `/hu-checklist HU-0X` (plantilla de 4 fases: planificar → codificar → validar → cerrar).

## Alcance por HU (anti-invento)

La HU y sus criterios de aceptación son el alcance exacto: **ni un campo, ni un botón, ni un filtro de más**.
Todo elemento visible debe trazarse a un criterio (`HU-0X Cn`); lo que no está pedido no se crea.
Si algo parece "necesario" pero no está en los criterios → se PREGUNTA al usuario antes de agregarlo.
Los defaults del sistema (rol `user`, timestamps) no cuentan como campos.

## Skills (cómo trabajar con ellas)

- El agente descubre skills vía tool `skill` y las carga bajo demanda:
  - `skill({ name: "expo-sdk57-guide" })` — SDK 57, permisos, EAS, OTA vs rebuild.
  - `skill({ name: "andean-design-system" })` — tokens, componentes, anti-slop.
  - `skill({ name: "native-ux-patterns" })` — estados, offline, GPS, a11y, performance.
- Skills oficiales externas (instalar una vez por máquina, requieren `npx skills`):
  ```bash
  npx skills add expo/skills                                   # oficiales Expo (expo-overview, expo-router, expo-native-ui, expo-design-system, expo-animation, expo-data-fetching, expo-upgrade, eas-*)
  npx skills add vercel-labs/agent-skills --skill react-native-skills   # performance RN
  npx skills add vercel-labs/agent-skills --skill composition-patterns  # componentización
  ```
- Subagentes del proyecto (`.opencode/agents/`, invocar con `@nombre`): `@expo-native-expert`, `@andean-ui-designer`, `@mobile-ux-reviewer`, `@clean-arch-guardian`, `@qa-tdd-runner`.

## Docs fuente (leer bajo demanda, no todo de golpe)

- `CLEAN_ARCH_RULES.md` — capas, puertos/usecases, screaming/colocalización, Regla de Tres.
- `docs/ARCHITECTURE.md` + `docs/MODULE_GUIDE.md` — estructura y cómo agregar módulos HU-03…HU-10.
- `docs/DESIGN_RULES.md` — sistema visual completo.
- `docs/USER_STORIES.md` — estado real por HU (ninguna al 100%; regla T9 vigente).
- `app.json` / `firestore.rules` — permisos y reglas antes de cambiar auth/datos.

## Anti-patrones (fallan review)

1. Importar `localStorage`, `window`, `document` o `express` en código nativo. *(Deuda pendiente de revisar: polyfills en `index.ts:2-21`.)*
2. Hardcodear colores/espaciados fuera de `theme.ts`; crear archivos `Native*`; validar manual sin Zod.
3. Lógica de negocio dentro de vistas (va en `core/application` con puertos); roles chequeados solo en UI.
4. Fallbacks de auth ante credencial inválida (solo red, vía `isNetworkError`).
5. Silenciar errores de `tsc` o `expo-doctor` en el reporte final.
