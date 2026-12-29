# Trekkin Bolivia

Aplicación de senderismo para explorar rutas, descargar mapas, planificar salidas y registrar recorridos GPS en Android, iOS y web. Usa Expo SDK 58, React Native 0.88, TypeScript, Zustand y Firebase.

**Estado de producto** · [V1.1 y primeras funciones de V2](docs/CAMPO_V11.md) · [13 historias de usuario](docs/USER_STORIES.md) · [Fichas de prueba](docs/hu/README.md) · [Diagramas de flujo](docs/AUDITORIA_E2E.md) · [Pendientes priorizados](docs/BACKLOG.md)

La versión binaria declarada sigue siendo 1.0.1. V1.1 identifica el trabajo de producto de esta rama. Las compilaciones anteriores no incorporan estos cambios.

## Probar la app

Con Node y npm compatibles con Expo SDK 58, instala las versiones fijadas en el repositorio.

```sh
npm ci
npm run web
```

Para Metro en la red local usa `npx expo start --lan`. Para probar el arranque web sin conexión ejecuta `npm run export:web`, sirve `dist/` desde la raíz en localhost o HTTPS, entra una vez con red y descarga una ruta compatible. La prueba de GPS con la pantalla bloqueada requiere una compilación nativa y permisos del sistema. Consulta la [guía para iPhone](docs/IPHONE.md) y la [matriz nativa](docs/VALIDACION_NATIVA.md).

| Para probar | Entra en |
| --- | --- |
| Contrastar dos salidas | Explorar → Comparar → elige dos rutas → Ver A o Ver B |
| Preparar la mochila | Detalle de ruta → Equipo recomendado → terreno y noche |
| Ver el relieve antes de caminar | Planificar → Crear nueva ruta → Importar GPX, KML o CSV con altitudes |
| Consultar avances | Historial → Mi progreso → Todo, 7 días o 30 días |
| Notificar un dato incorrecto | Detalle → Reportar información incorrecta, con sesión iniciada |
| Revisar avisos | Gestión de usuarios → Reportes de rutas, con una cuenta administradora |

## Datos y puesta en servicio

`src/infrastructure/firebase/config.ts` usa el proyecto de `firebase-applet-config.json` y una base Firestore con nombre. Antes de activar esta versión, revisa y prueba [el contrato de datos](docs/DATABASE.md) y las reglas de `firestore.rules` en el entorno de destino. Los borradores transaccionales, la altitud de los extremos y los reportes necesitan las reglas actualizadas. Las pruebas locales usan cuentas ficticias y emuladores. Ejecuta las semillas solo en un entorno de pruebas identificado, con las claves configuradas mediante variables de entorno.

Los paquetes offline contienen GPX y PMTiles. El GPX de una actividad se sincroniza con Storage privado. Las fotos de las paradas y las listas de equipo se conservan en el dispositivo. Un enlace público requiere una ruta publicada.

## Desarrollo y verificación

```sh
npm run lint
npm test
npx expo-doctor
```

`npm test` encadena 34 programas TypeScript y la prueba del arranque web sin red. Incluye una comprobación de conectividad con Firestore. Para los recorridos completos, consulta [QA web y emuladores](scripts/qa/README.md), [campo](docs/VALIDACION_CAMPO.md) y [GPS en segundo plano](docs/BACKGROUND_GPS.md).

- [Arquitectura](docs/ARCHITECTURE.md) y [guía de módulos](docs/MODULE_GUIDE.md). El dominio y los casos de uso están en `src/core/`, las integraciones en `src/infrastructure/` y las vistas en `src/presentation/`.
- [Reglas de diseño](docs/DESIGN_RULES.md). Los controles compartidos están en `components/ui` y los de preparación y métricas en `components/field`, dentro de presentación.
- [Modelo de datos](docs/DATABASE.md). Las reglas de Firestore y Storage se mantienen por separado. Los scripts `seed:test` y `seed:routes` requieren `SEED_TEST_PASSWORD` y `SEED_PASSWORD` respectivamente.
