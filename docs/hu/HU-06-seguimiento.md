# HU-06 · Realizar una Ruta Existente

**Senderista registrado** · [Criterios y porcentaje formal](../USER_STORIES.md) · [Índice](README.md)

Como senderista en campo quiero seguir una ruta con GPS en vivo para guiarme por el trazado oficial, chequear checkpoints y guardar mi historial.

## Recorrido de comprobación · 28 de diciembre de 2026

Guía GPS, alerta de desvío con margen, pausas e historial con periodos.

1. Iniciar la guía desde una ruta descargada, alejarse más de 50 m y regresar a 35 m o menos. La alerta se activa y luego se retira.
2. Pausar, reanudar y terminar. Revisar el estado completo o incompleto y el progreso de 7 y 30 días en el historial de la cuenta.

## Evidencia técnica

- La pantalla [`TrackingView.tsx`](../../src/presentation/views/activity/TrackingView.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`StartActivity.usecase.ts`](../../src/core/application/activity/StartActivity.usecase.ts).
- Prueba automatizada en [`activity_hu6.test.ts`](../../src/tests/activity_hu6.test.ts).
- El guion [`field_flow.py`](../../scripts/qa/field_flow.py) cubre parte del recorrido en navegador.

## Pendiente de aceptación

Contrastar medidas y avisos accesibles en campo. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
