# HU-13 · Filtros avanzados en catálogo

**Visitante / usuario autenticado** · [Criterios y porcentaje formal](../USER_STORIES.md) · [Índice](README.md)

Como usuario del catálogo quiero filtrar por distancia y duración para encontrar rutas acordes a mi tiempo y condición física.

## Recorrido de comprobación · 28 de diciembre de 2026

Combinación de filtros y comparación de dos resultados.

1. Combinar nombre, dificultad, distancia y duración. Verificar los resultados, el estado vacío y la recuperación al limpiar filtros.
2. Con dos resultados o más, elegir dos rutas, revisar sus métricas y abrir una de ellas. Al volver se conservan filtros, foco y posición.

## Evidencia técnica

- La pantalla [`CompareRoutes.tsx`](../../src/presentation/views/explore/CompareRoutes.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`ListPublishedRoutesPaginated.usecase.ts`](../../src/core/application/explore/ListPublishedRoutesPaginated.usecase.ts).
- Prueba automatizada en [`catalog_hu3.test.ts`](../../src/tests/catalog_hu3.test.ts).
- El guion [`view_transitions.py`](../../scripts/qa/view_transitions.py) cubre parte del recorrido en navegador.

## Pendiente de aceptación

Validar con catálogo amplio y lectores de pantalla. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
