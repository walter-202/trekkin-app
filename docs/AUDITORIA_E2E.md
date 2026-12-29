# Trekkin Bolivia · Recorridos de extremo a extremo

El [visor de la auditoría inicial](trekkin_user_flow_diagrams_decisiones_e2e_hd_vector.html) conserva las pantallas y decisiones de aquella revisión. Los siguientes diagramas añaden los recorridos de V1.1 y la primera entrega de V2. Las ramas de error muestran el comportamiento previsto. La tabla al final distingue lo que se ejercitó en esta ronda.

## Elegir y preparar una ruta

```mermaid
flowchart TD
    A[Buscar y filtrar] --> B{¿Hay dos resultados o más?}
    B -->|Sí| C[Elegir dos rutas]
    C --> D[Comparar métricas]
    D -->|Cambiar selección| C
    D -->|Ver A o B| E[Ficha]
    B -->|Una| E
    B -->|Ninguna| A
    E --> F[Elegir terreno y marcar equipo]
    F --> G{¿Hay altitudes suficientes?}
    G -->|Sí| H[Perfil, cobertura y pendiente]
    G -->|No| I[Explicar el límite y mostrar los datos disponibles]
    H --> J[Preparar descarga]
    I --> J
    J --> K{¿GPX y mapa íntegros?}
    K -->|Sí| L[Consultar y comenzar sin red]
    K -->|No| M[Reintentar la descarga]
    M --> J
```

## Guardar en dos dispositivos

```mermaid
flowchart TD
    A[Editar el plan y conservar cambios locales] --> B{¿Hay conexión?}
    B -->|No| C[Conservar el borrador y reintentar]
    C --> B
    B -->|Sí| D{¿Sigue siendo un borrador propio?}
    D -->|No| E[Detener la escritura]
    D -->|Sí| F{¿Coincide la revisión?}
    F -->|Sí| G[Guardar y confirmar la nueva revisión]
    F -->|No| H[Ver versiones local y remota]
    H -->|Seguir editando| A
    H -->|Crear copia privada| I[Generar otro ID y volver a confirmar la salida]
    H -->|Usar la nube| J{¿Descartar cambios locales?}
    J -->|Cancelar| H
    J -->|Confirmar| K{¿Respondió el servidor?}
    K -->|Sí| L[Abrir la versión actual]
    K -->|No| C
```

## Seguir el recorrido y registrar problemas

```mermaid
flowchart TD
    A[Guía activa con posición válida] --> B{¿A más de 50 m?}
    B -->|Sí| C[Mostrar aviso de desvío]
    C --> D{¿A 35 m o menos?}
    D -->|No| C
    D -->|Sí| E[Retirar el aviso]
    B -->|No| F[Continuar o pausar]
    E --> F
    F --> G[Finalizar y guardar localmente]
    G --> H[Exportar GPX o sincronizar al recuperar la red]
    H --> I[Consultar Mi progreso]
    J[Detectar un error en la ficha] --> K[Iniciar sesión y describirlo]
    K --> L{¿Texto válido y conexión?}
    L -->|No| K
    L -->|Sí| M[Crear aviso privado]
    M --> N[Administración revisa y confirma el cierre]
```

## Evidencia y límites

| Prueba | Qué se verificó | Límite |
| --- | --- | --- |
| `public_flow.py` y `view_transitions.py` | Catálogo, filtros, acceso, retorno, foco, posición y movimiento reducido | Motores de navegador |
| `field_features.py` | Comparación, lista guardada, validación, reporte y cierre, alturas, copia y recuperación de la nube, periodos del historial | Dos sesiones del mismo usuario y una de administración en emuladores locales |
| `field_features.py --record` | Envío de un plan a revisión confirmado en otra sesión | Posiciones simuladas en Chromium |
| `field_flow.py` | Reinicio sin red, zoom, arrastre, alerta y regreso al trazado, exportación y subida única | Mapa local de Obrajes |
| `activity_flow.py` y `shared_flow.py` | Recuperación de tramos, mismo GPX en dos sesiones y regreso desde un enlace compartido | Pendiente comprobar la entrega entre aplicaciones nativas |

[Protocolo de reproducción](../scripts/qa/README.md) · [Resultados detallados](VALIDACION_CAMPO.md) · [Matriz física y nativa](VALIDACION_NATIVA.md) · [Estado por historia](hu/README.md)
