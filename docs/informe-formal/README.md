# Índice — Informe formal Trekkin App

> **Qué es este documento.** Informe formal en Markdown (UNANDES), con estructura de `docs/INFORME_TEMPLATE.docx` (molde académico + Scrum) y una extensión propia: **por cada sprint, análisis → diseño → implementación → pruebas**.
>
> **Fuente de avance:** `docs/USER_STORIES.md` (actualizada 2026-12-25) y `docs/BACKLOG.md`. El docx académico anterior solo aporta UML/capturas; **no** manda en porcentajes ni en hechos técnicos.
> **Regla:** nada es 100% sin matriz de dispositivo + revisión UI + OK del equipo.
> **Idioma:** prosa académica en español neutro; identificadores de código en inglés.

## Estructura

| #   | Archivo                                                      | Contenido                                                                                                      |
| --- | :----------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| 1   | [01-parte-teorica.md](01-parte-teorica.md)                   | Introducción, problema, objetivos, justificación, metodología (Scrum + investigación), recursos, marco teórico |
| 2   | [02-marco-practico.md](02-marco-practico.md)                 | Análisis del problema, RF/RNF/RN, HU, Product Backlog, MoSCoW, planificación de sprints                        |
| 3   | [03-sprints.md](03-sprints.md)                               | **Extensión:** 5 sprints (equivalentes a 3 macro-entregas) — análisis, diseño, implementación y pruebas        |
| 4   | [03-ui-bibliografia-anexos.md](03-ui-bibliografia-anexos.md) | Interfaz de usuario, bibliografía, anexos *(los 17 UML viven en `docs/assets/informe/uml-*.png`)*              |

## Cómo mejorar este informe

1. Editá el archivo correspondiente (un capítulo por archivo).
2. Si cambia el avance de una HU, actualizá `%` solo en `USER_STORIES.md` y luego reflejalo aquí.
3. Si agregás una imagen nueva, guardala en `docs/assets/informe/` y referenciala con ruta relativa `../assets/informe/…`.
4. Al exportar a `.docx`, podés concatenar los archivos `01`…`03-ui-bibliografia-anexos.md` en ese orden (el índice queda como TOC).

## Fuentes que mandan

| Tema                  | Fuente                                                                |
| :-------------------- | :-------------------------------------------------------------------- |
| % por HU              | `docs/USER_STORIES.md`                                                |
| Qué falta / orden     | `docs/BACKLOG.md` (BK-001…BK-053)                                     |
| Arquitectura y datos  | `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `firestore.rules`, código |
| Texto de apoyo (no %) | `docs/INFORME_PRESENTACION_CLIENTE.md`                                |
| Estructura académica  | `docs/INFORME_TEMPLATE.docx` (Lidemoda — solo molde)                  |

## Imágenes disponibles (`docs/assets/informe/` — **26 PNG**)

- **UML (17):** `uml-uso-sistema-overview.png`, `uml-cu01-registrar.png`…`uml-cu09-finalizar-gestionar.png`, `uml-sec-cu01-registrar.png`, `uml-sec-cu02-sesion.png`, `uml-sec-cu09-finalizar.png`, `uml-sec-cu09-revision-admin.png`, `uml-com-cu04-descarga.png`, `uml-com-cu05-compartir.png`, `uml-com-cu08-grabar.png`.
- **UI (9):** `ui-catalogo-hu03.png`, `ui-detalle-huayna-potosi.png`, `ui-detalle-illimani.png`, `ui-detalle-valle-luna.png`, `ui-realizar-ruta-lista.png`, `ui-planificacion-vacia.png`, `ui-grabar-ruta-gps.png` *(muestra pausa)*, `ui-grabar-pausada.png` *(muestra modal finalizar con error de pausa)*, `ui-actividad-guardada.png`.
