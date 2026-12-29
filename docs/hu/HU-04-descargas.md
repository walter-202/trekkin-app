# HU-04 · Descargar Ruta Offline

**Senderista autenticado** · [Criterios y porcentaje formal](../USER_STORIES.md) · [Índice](README.md)

Como senderista sin cobertura quiero descargar ruta + mapa base para consultarla en campo sin internet.

## Recorrido de comprobación · 28 de diciembre de 2026

Paquete GPX y PMTiles, visor, perfil y equipo local.

1. Descargar la ruta de Obrajes, esperar la confirmación e iniciar la aplicación sin red. Comprobar el mapa, el itinerario y la lista de equipo.
2. Desplazar y ampliar el mapa y comenzar el recorrido. Un archivo incompleto o dañado debe requerir recuperación antes de indicar disponibilidad.

## Evidencia técnica

- La pantalla [`OfflineRouteDetailView.tsx`](../../src/presentation/views/downloads/OfflineRouteDetailView.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`DownloadRouteOffline.usecase.ts`](../../src/core/application/offline/DownloadRouteOffline.usecase.ts).
- Prueba automatizada en [`offline_bundle.test.ts`](../../src/tests/offline_bundle.test.ts).
- El guion [`field_flow.py`](../../scripts/qa/field_flow.py) cubre parte del recorrido en navegador.

## Pendiente de aceptación

Verificar integridad y arranque en frío en teléfonos. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
