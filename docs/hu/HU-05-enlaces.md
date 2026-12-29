# HU-05 · Compartir Ruta Publicada

**Senderista / Usuario** · [Criterios y porcentaje formal](../USER_STORIES.md) · [Índice](README.md)

Como usuario quiero compartir una ruta pública por enlace y mensajería para difundirla con mi grupo.

## Recorrido de comprobación · 28 de diciembre de 2026

Compartir ruta publicada y volver tras autenticación.

1. Copiar el enlace de una ruta publicada y abrirlo en una sesión sin autenticar.
2. Completar el acceso y comprobar que se recupera la misma ruta. Verificar recarga, regreso y enlace no disponible.

## Evidencia técnica

- La pantalla [`ShareModal.tsx`](../../src/presentation/views/explore/ShareModal.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`ShareRoute.usecase.ts`](../../src/core/application/share/ShareRoute.usecase.ts).
- Prueba automatizada en [`share_hu5.test.ts`](../../src/tests/share_hu5.test.ts).
- El guion [`shared_flow.py`](../../scripts/qa/shared_flow.py) cubre parte del recorrido en navegador.

## Pendiente de aceptación

Probar el receptor y el menú nativo de compartir. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
