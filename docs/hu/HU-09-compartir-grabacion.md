# HU-09 · Compartir ruta recién grabada

**Usuario** · [Criterios y porcentaje formal](../USER_STORIES.md) · [Índice](README.md)

Como usuario de la aplicación quiero compartir una ruta que acabo de grabar y guardar para enviar el enlace de la ruta a otras personas mediante WhatsApp, redes sociales, mensajería u otros medios disponibles en el dispositivo.

## Recorrido de comprobación · 28 de diciembre de 2026

GPX privado exportable y enlace cuando la ruta asociada es pública.

1. Finalizar una grabación libre, exportar su GPX y comprobar que una actividad privada no genera un enlace público.
2. Para una ruta asociada ya publicada, comprobar la opción de enlace. Abrir el archivo GPX desde otra aplicación en un teléfono.

## Evidencia técnica

- La pantalla [`ExportGpxButton.tsx`](../../src/presentation/views/activity/ExportGpxButton.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`ShareGpxFile.usecase.ts`](../../src/core/application/share/ShareGpxFile.usecase.ts).
- Prueba automatizada en [`gpx_delivery.test.ts`](../../src/tests/gpx_delivery.test.ts).
- El guion [`activity_flow.py`](../../scripts/qa/activity_flow.py) cubre parte del recorrido en navegador.

## Pendiente de aceptación

Verificar adjunto en apps externas de Android e iOS. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
