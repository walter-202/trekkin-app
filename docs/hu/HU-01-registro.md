# HU-01 · Registrar Cuenta

**Visitante** · [Criterios y porcentaje formal](../USER_STORIES.md) · [Índice](README.md)

Como usuario nuevo quiero registrar una cuenta con mis datos y acceso para ingresar a las funciones protegidas y gestionar mi perfil de senderista.

## Recorrido de comprobación · 28 de diciembre de 2026

Alta, validación de campos y retorno al acceso.

1. Abrir el registro y enviar datos incompletos. Comprobar los mensajes, corregir los campos y aceptar las normas.
2. Dar de alta una cuenta ficticia nueva y confirmar que se vuelve al acceso sin iniciar una sesión automática. Repetir con el correo registrado.

## Evidencia técnica

- La pantalla [`RegisterForm.tsx`](../../src/presentation/views/auth/RegisterForm.tsx) forma parte del recorrido.
- Caso de uso relacionado en [`RegisterUser.usecase.ts`](../../src/core/application/auth/RegisterUser.usecase.ts).
- Prueba automatizada en [`auth_hu1_hu2.test.ts`](../../src/tests/auth_hu1_hu2.test.ts).
- El guion [`public_flow.py`](../../scripts/qa/public_flow.py) cubre parte del recorrido en navegador.

## Pendiente de aceptación

Revisión de teclado y errores en ambos sistemas. La revisión del equipo y la matriz física siguen abiertas. Ver [evidencia de campo](../VALIDACION_CAMPO.md), [alcance de la entrega](../CAMPO_V11.md) y [guiones de prueba](../../scripts/qa/README.md).
