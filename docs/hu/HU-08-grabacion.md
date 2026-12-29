# HU-08 · Grabar Ruta con GPS

**Senderista autenticado** · [Criterios y porcentaje formal](../USER_STORIES.md) · [Índice](README.md)

Como montañista quiero registrar el trayecto con GPS para medir distancia real, paradas y exportar una ruta auténtica.

## Recorrido de comprobación · 28 de diciembre de 2026

Grabación, recuperación, GPX y perfil con cortes en las pausas.

1. Iniciar la grabación libre o desde un plan confirmado. Añadir paradas, pausar y reanudar manteniendo tramos independientes.
2. Interrumpir y recuperar la actividad. Tras finalizar, exportar el GPX y contrastar los puntos, el perfil, los tiempos y la sincronización al volver la red.

## Evidencia técnica

- La pantalla [`ResultView.tsx`](../../src/presentation/views/activity/ResultView.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`FinishActivity.usecase.ts`](../../src/core/application/activity/FinishActivity.usecase.ts).
- Prueba automatizada en [`background_location.test.ts`](../../src/tests/background_location.test.ts).
- El guion [`activity_flow.py`](../../scripts/qa/activity_flow.py) cubre parte del recorrido en navegador.

## Pendiente de aceptación

Medir batería y continuidad en segundo plano con bloqueo. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
