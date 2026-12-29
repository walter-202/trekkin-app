# HU-02 · Sesión, Perfil e Identidad

**Usuario registrado / Administrador** · [Criterios y porcentaje formal](../USER_STORIES.md) · [Índice](README.md)

Como usuario registrado quiero gestionar mi sesión, consultar mi perfil y actualizar mis datos para mantener mi identidad al día.

## Recorrido de comprobación · 28 de diciembre de 2026

Sesión, perfil y contraseña.

1. Entrar con una cuenta de prueba, modificar nombre y alias y comprobar los datos al reabrir el perfil.
2. Comprobar los errores al cambiar la contraseña y cerrar sesión. Verificar la recuperación de la cuenta al volver a iniciar sesión.

## Evidencia técnica

- La pantalla [`EditProfileView.tsx`](../../src/presentation/views/profile/EditProfileView.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`ChangePassword.usecase.ts`](../../src/core/application/auth/ChangePassword.usecase.ts).
- Prueba automatizada en [`auth_hu1_hu2.test.ts`](../../src/tests/auth_hu1_hu2.test.ts).
- El guion [`shared_flow.py`](../../scripts/qa/shared_flow.py) cubre parte del recorrido en navegador.

## Pendiente de aceptación

Confirmar persistencia y recuperación en los dispositivos. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
