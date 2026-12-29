# HU-07 · Planificar Nueva Ruta (Borrador)

**Senderista autenticado** · [Criterios y porcentaje formal](../USER_STORIES.md) · [Índice](README.md)

Como explorador quiero trazar puntos provisionales o importar un archivo de ruta para consolidar datos antes de la expedición.

## Recorrido de comprobación · 28 de diciembre de 2026

Importación con altitudes, editor y control de versiones de borradores.

1. Importar un GPX con altitudes, guardar y abrir el mismo borrador en una segunda sesión. Confirmar que el perfil mantiene sus alturas.
2. Modificar el mismo original desde dos sesiones. Conservar ambas versiones como borradores separados y comprobar en una segunda colisión el descarte confirmado.

## Evidencia técnica

- La pantalla [`PlanForm.tsx`](../../src/presentation/views/record/PlanForm.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`UpdatePlan.usecase.ts`](../../src/core/application/plan/UpdatePlan.usecase.ts).
- Prueba automatizada en [`plan_hu7.test.ts`](../../src/tests/plan_hu7.test.ts).
- El guion [`field_features.py`](../../scripts/qa/field_features.py) cubre parte del recorrido en navegador.

## Pendiente de aceptación

Validar pérdida de red y reconexión en dos equipos físicos. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
