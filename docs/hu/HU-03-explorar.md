# HU-03: Explorar y Consultar Rutas — 🟡 75% (corregido en código; pendiente deploy/campo)

- **Dueño:** desbloqueo mapas 2026-09-17 · **Rama observada:** `main` (`0ea1829`)
- **Rol:** Visitante / Senderista.
- **Narrativa:** como senderista o visitante quiero explorar el catálogo público
  para evaluar la excursión antes de salir.
- **Figura oficial:** `docs/USER_STORIES.md` § HU-03.
- **Plan de motor:** `docs/plan/plan_mapas_on_offline.md` (v7 MapLibre GL).

## DoD vigente (código y evidencia automatizada)

1. `C1` Catálogo público en `src/presentation/views/explore/ExploreView.tsx`
   (`ListPublishedRoutesPaginatedUseCase` vía `routeService`), con cursor
   estable y carga paginada.
2. `C2` Búsqueda texto + chips dificultad con `RouteFiltersSchema`.
3. `C3` `RouteCard`: nombre, tramo, km, horas, badge y foto. **0 mapas en el feed.**
4. `C4` Detalle público para visitantes: header, métricas, itinerario y
   checkpoints. Mostrar el detalle no requiere iniciar sesión.
5. `C5` Mapa online `TrekMap` con MapLibre GL JS/OpenFreeMap. El trazado usa el
   `RoutePreview` compacto y acotado guardado en Firestore; como compatibilidad
   de migración, una ruta legacy sin preview puede usar `waypoints`, acotados
   antes de dibujarse. El detalle no descarga GPX ni PMTiles de Firebase Storage
   y no pasa `offlinePackPath` a `TrekMap`. 0 Google Maps SDK.
6. `C6` Gate: tracking y descarga offline requieren sesión; la descarga solo se
   habilita cuando el par publicado GPX + PMTiles está completo, marcado
   `uploaded`, comparte versión y pasa las validaciones de metadata, MIME y ruta
   canónica de Storage. *(Corregido en código: `RouteDetailSupport.usecase.ts` ahora exige par válido + `estimateRouteOfflineSize`.)*
7. `C7` Publicación genera/valida el preview versionado y elimina los
   `waypoints` completos del documento público de Firestore.
8. `C8` Cache de detalle en AsyncStorage: conserva metadata y geometría compacta,
   no bytes GPX/PMTiles; se identifica por ruta y versión/hash del preview, tiene
   máximo 30 detalles y sirve el dato guardado mientras refresca desde Firestore.

## Evidencia y brecha

Estado funcional actualizado: **75%** (corregido y verificado en código/QA web; `npm test` 32/32, `tsc` 0).
`isGuest`/`exitGuest` en `App.tsx`, índice compuesto en `firestore.indexes.json` (pendiente deploy),
`RouteSchema` (`downloadUrl`/`accuracy`/`coverImageUrl`), `GetRouteDetailWithCache` +
`RouteDetailCacheRepository.remove` cableado en `RouteDetailView.tsx`, cambios consecutivos de
`mapTheme` en `TrekMap.web.tsx` (re-QA web PASS), chips `Fácil`/`Difícil` con tilde, filtros avanzados
HU-13 (`distanceRange`/`durationRange` en `ExploreView` + `catalog_hu3`), y scripts seed corregidos
(`elevationGainM` alineado; *pendiente ejecución en vivo de seeds*). Siguen pendientes deploy Firebase,
Emulator, Expo Go/dispositivo y `/ui-review`.

## Qué se rechazó (no reabrir)

- `react-native-maps` + `UrlTile` / Carto / `mapType="none"`: en Android el
  renderer **es** Google; sin key = lienzo oscuro + logo. OSM no es un provider
  de ese paquete. OpenFreeMap no es PNG `{z}/{x}/{y}`.
- Placeholder web “Vista Web — Trekkin Bolivia”: era la ausencia de renderer.

## Cómo probar

Ver `docs/plan/plan_mapas_on_offline.md` §4 (web local + Expo Go). Las pruebas
automatizadas actuales para esta HU son:

- Catálogo/preview: `src/tests/catalog_hu3.test.ts`,
  `src/tests/route_preview_hu3.test.ts`.
- Publicación Firestore: `src/tests/route_publication_artifacts.test.ts`,
  `src/tests/firestore_rules_published_preview.test.ts`.
- Detalle online, compatibilidad legacy y gate de descarga: `src/tests/route_detail_online_hu3.test.ts`.
- Cache acotado y stale-while-revalidate: `src/tests/route_detail_cache_hu3.test.ts`.
- Contrato cartográfico: `src/tests/map_service_hu3.test.ts`.

## Refinamiento histórico (2026-09-16, no incorporado)

Se propuso que el visitante viera solo el catálogo y que el detalle exigiera
login, sujeto a confirmación de criterios `C1'`–`C6'`. Esa propuesta histórica
no se incorporó al DoD vigente: `C4` mantiene el detalle público y `C6` protege
las acciones de tracking/descarga, no la consulta.

## Recorrido de comprobación · 28 de diciembre de 2026

Fichas, mapa, esfuerzo, equipo y reporte de datos incorrectos.

1. Buscar dos rutas públicas y abrir una ficha. Revisar la estimación de esfuerzo, personalizar el equipo y regresar sin perder la posición del catálogo.
2. Enviar un aviso de acceso con sesión iniciada y verificar su aparición en la bandeja de administración. El cambio de estado del aviso deja la ficha intacta.

## Evidencia técnica

- La pantalla [`RouteDetailView.tsx`](../../src/presentation/views/explore/RouteDetailView.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`RouteDetailSupport.usecase.ts`](../../src/core/application/explore/RouteDetailSupport.usecase.ts).
- Prueba automatizada en [`route_detail_online_hu3.test.ts`](../../src/tests/route_detail_online_hu3.test.ts).
- El guion [`field_features.py`](../../scripts/qa/field_features.py) cubre parte del recorrido en navegador.

## Pendiente de aceptación

Aplicar reglas en destino y verificar rutas con y sin altitud. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
