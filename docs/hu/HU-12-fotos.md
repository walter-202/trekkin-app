# HU-12 · Fotos georreferenciadas en grabación

**Senderista autenticado** · [Criterios y porcentaje formal](../USER_STORIES.md) · [Índice](README.md)

Como explorador en levantamiento quiero adjuntar fotos a la ruta o a un punto para enriquecer el registro de campo.

## Recorrido de comprobación · 28 de diciembre de 2026

Fotos georreferenciadas locales, galería y recuperación.

1. Durante una grabación, probar permiso denegado, cancelación, captura y galería. Guardar una foto en una parada y verificar sus coordenadas.
2. Reiniciar la aplicación, recuperar la parada y revisar la foto sin red. Las imágenes quedan en el dispositivo y la sincronización del GPX es independiente.

## Evidencia técnica

- La pantalla [`AddCheckpointModal.tsx`](../../src/presentation/views/activity/AddCheckpointModal.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`AddCheckpoint.usecase.ts`](../../src/core/application/activity/AddCheckpoint.usecase.ts).
- Prueba automatizada en [`checkpoint_photo.test.ts`](../../src/tests/checkpoint_photo.test.ts).

## Pendiente de aceptación

Prueba física de cámara, permisos, falta de espacio y reinicio. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
