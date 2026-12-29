# HU-11 · Certificar offline en campo

**Senderista autenticado** · [Criterios y porcentaje formal](../USER_STORIES.md) · [Índice](README.md)

Como senderista sin cobertura quiero confirmar que la ruta descargada funciona en modo avión para usarla con confianza en expedición.

## Recorrido de comprobación · 28 de diciembre de 2026

Pruebas de arranque y navegación sin red en entorno controlado.

1. En un teléfono físico, descargar la ruta con conexión, activar el modo avión y cerrar y volver a abrir la aplicación. Comprobar mapa, trazado y controles.
2. Registrar coordenadas, probar la pausa y la reanudación, exportar el GPX y contrastar el archivo sincronizado. Documentar dispositivo, sistema, autonomía y cobertura.

## Evidencia técnica

- La pantalla [`OfflineRouteDetailView.tsx`](../../src/presentation/views/downloads/OfflineRouteDetailView.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`GetOfflineRoute.usecase.ts`](../../src/core/application/offline/GetOfflineRoute.usecase.ts).
- Prueba automatizada en [`offline_map_fallback.test.ts`](../../src/tests/offline_map_fallback.test.ts).
- El guion [`field_flow.py`](../../scripts/qa/field_flow.py) cubre parte del recorrido en navegador.

## Pendiente de aceptación

Pendiente la certificación en campo de ambas plataformas. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
