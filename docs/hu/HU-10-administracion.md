# HU-10 · Gestionar Usuarios y Roles

**Administrador** · [Criterios y porcentaje formal](../USER_STORIES.md) · [Índice](README.md)

Como admin quiero listar, detallar, bloquear/desbloquear y cambiar roles con bitácora para asegurar la plataforma.

## Recorrido de comprobación · 28 de diciembre de 2026

Gestión de usuarios y roles, bitácora y bandeja de reportes de rutas.

1. Con una cuenta de administración de prueba, buscar un usuario, consultar sus datos y verificar el registro de los cambios de rol o bloqueo. Revertir los cambios de prueba.
2. Abrir la bandeja de reportes de rutas, revisar un aviso y confirmar su cierre. Verificar que desaparece de los abiertos sin cambiar la ruta.

## Evidencia técnica

- La pantalla [`ReportInbox.tsx`](../../src/presentation/views/profile/ReportInbox.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`ListUsers.usecase.ts`](../../src/core/application/admin/ListUsers.usecase.ts).
- Prueba automatizada en [`user_management_hu10.test.ts`](../../src/tests/user_management_hu10.test.ts).
- El guion [`field_features.py`](../../scripts/qa/field_features.py) cubre parte del recorrido en navegador.

## Pendiente de aceptación

Revisar y desplegar permisos en la base nombrada. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
