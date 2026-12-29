# Trazabilidad por HU — trekkin-app

> Traza operativa por dev. La figura oficial sigue en `../USER_STORIES.md`.
> Regla: si cambia un DoD, se actualiza `USER_STORIES.md` en el mismo commit (protocolo HU).
> Un archivo por HU: `HU-XX-nombre.md` clonado desde `_template.md`.

| HU | Módulo | Estado | Dueño / rama | Traza |
| :--- | :--- | :---: | :--- | :--- |
| HU-01 | Registro | 🟢 90% | por asignar | [Ficha](HU-01-registro.md) |
| HU-02 | Sesión/perfil | 🟢 85% | por asignar | [Ficha](HU-02-cuenta.md) |
| HU-03 | Explorar | 🟡 75% | integrado en `main` (`0ea1829`) | [Ficha](HU-03-explorar.md) |
| HU-04 | Offline | 🟡 55% | por asignar | [Ficha](HU-04-descargas.md) |
| HU-05 | Compartir | 🟡 75% | por asignar | [Ficha](HU-05-enlaces.md) |
| HU-06 | Realizar | 🟡 60% | por asignar | [Ficha](HU-06-seguimiento.md) |
| HU-07 | Planificar | 🟢 85% | por asignar | [Ficha](HU-07-planificacion.md) |
| HU-08 | Grabar GPS | 🟡 60% | por asignar | [Ficha](HU-08-grabacion.md) |
| HU-09 | Compartir ruta grabada | 🟡 60% | por asignar (RF-36/37, sin moderador) | [Ficha](HU-09-compartir-grabacion.md) |
| HU-10 | Admin/roles | 🟢 90% | por asignar | [Ficha](HU-10-administracion.md) |
| HU-11 | Offline certificado | ⏳ Roadmap | por asignar | [Ficha](HU-11-certificacion-offline.md) |
| HU-12 | Fotos en grabación | 🟡 70% | por asignar | [Ficha](HU-12-fotos.md) |
| HU-13 | Filtros avanzados | 🟡 75% | por asignar (RF-06) | [Ficha](HU-13-filtros.md) |

## Cómo agregar tu HU

1. Copia `_template.md` → `HU-XX-nombre.md`.
2. Completa dueño, rama, % real, DoD con IDs `HU-XX Cn`, evidencia `ruta:línea` y siguiente paso.
3. Actualiza la fila de esta tabla en el mismo commit.
