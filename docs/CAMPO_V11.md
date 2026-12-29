# Trekkin Bolivia · Funciones de campo y avances de V2

Corte del 28 de diciembre de 2026 sobre la base `8f3335c`. El nombre V1.1 identifica el alcance funcional de este trabajo. El número de compilación permanece en 1.0.1. La implementación está en la rama de trabajo y no se ha desplegado en Firebase ni distribuido a tiendas.

## Antes de salir

1. En **Explorar**, filtra hasta dejar dos o más resultados. Pulsa **Comparar**, elige dos rutas y revisa sus distancias, tiempos, desniveles positivos, dificultades publicadas, modalidades y esfuerzos orientativos. **Ver A** y **Ver B** abren la ficha correspondiente. **Cambiar selección** permite empezar de nuevo.
2. Abre **Equipo recomendado**. Elige sendero, roca o nieve y marca si pasarás la noche. La lista considera la duración y la dificultad. A partir de cuatro horas añade iluminación y reservas. Las marcas se guardan por cuenta y ruta en este dispositivo. Puedes volver a consultarlas desde Descargas. La lista sirve de guía, confirma el material técnico con alguien que conozca el lugar.
3. Para un recorrido propio, entra en **Planificar → Crear nueva ruta** e importa un GPX, KML o CSV con altitudes. Se admite un tramo continuo de 2 a 5002 puntos, hasta 2 MB. Las coordenadas modificadas a mano dejan de tener la altitud del punto anterior. La vista previa de una ruta publicada podría carecer de altitudes. Si está disponible, descarga el GPX para consultar el perfil exacto del archivo.
4. Descarga la ruta con red. Antes de salir comprueba que abre el mapa local y aparecen el trazado y el itinerario. Para probar en el terreno consulta la [matriz nativa](VALIDACION_NATIVA.md).

### Cómo leer el perfil

El eje horizontal mide la distancia recorrida en kilómetros y el vertical, la altitud en metros. La cobertura indica qué proporción de la distancia tiene altura medida en ambos extremos. El gráfico se corta en pausas o huecos y conserva los extremos al reducir trazados extensos. Con datos insuficientes se muestra una explicación. Un cero publicado y un dato ausente tienen significados distintos.

La pendiente destacada es el promedio de mayor magnitud observado en tramos de al menos 100 m. El signo distingue bajada y subida. Para el esfuerzo se suma a la distancia 1 km por cada 100 m de ascenso disponible. La estimación toma el nivel más exigente de los siguientes criterios.

| Nivel mínimo | Distancia o ascenso | Esfuerzo equivalente o duración | Magnitud de la pendiente observada |
| --- | --- | --- | --- |
| Moderado | 5 km o 250 m | 7 km o 3 horas | 15 % |
| Difícil | 12 km o 700 m | 16 km o 6 horas | 25 % |
| Experto | 20 km o 1200 m | 30 km o 10 horas | Sin umbral adicional |

Por debajo de los umbrales se indica fácil. La comparación utiliza las métricas del catálogo y la ficha puede incorporar también las pendientes del GPX. La clasificación publicada se conserva. Son estimaciones internas, sensibles al ruido del GPS. Hay que considerar aparte la aclimatación, el tiempo, la exposición y el terreno.

## Durante la salida y al volver

- **Desvío en guía activa.** Con un trazado de referencia y una posición válida, el aviso aparece por encima de 50 m y se retira al volver a 35 m o menos. Esta separación evita avisos intermitentes. La pausa detiene la alerta. Al reanudar se espera una nueva posición. El aviso funciona en la pantalla de seguimiento, incluso con la ruta descargada sin red. No se garantiza una notificación con el teléfono bloqueado.
- **Mi progreso.** El historial permite elegir todo, los últimos 7 o los últimos 30 días. Cuenta recorridos finalizados completos e incompletos de la cuenta actual, suma distancia y tiempo y calcula la velocidad sobre el tiempo acumulado. Muestra el máximo, las últimas cinco salidas y la diferencia de kilómetros cuando hay datos del periodo anterior. Los periodos son móviles, según la hora de inicio. Se usan los registros disponibles en el historial, que pueden ser parciales sin conexión. La lista inferior mantiene todas las fechas.
- **Correcciones de ruta.** Con sesión iniciada, abre una ruta publicada, elige **Reportar información incorrecta**, selecciona la categoría y describe el problema en 6 a 500 caracteres. Se requiere conexión. Administración ve hasta 25 reportes abiertos por consulta, puede actualizar la bandeja y confirmar el cierre. Cerrar un reporte conserva la ficha original. Para emergencias usa los canales locales correspondientes.

## Edición concurrente

Cada borrador guarda la última revisión reconocida por la nube. Si otra sesión modificó el original, el editor detiene el guardado y presenta ambas versiones. **Seguir editando** mantiene el trabajo local. **Guardar mi versión como copia** conserva el original y crea otro borrador privado que requiere confirmar de nuevo la salida. **Usar versión de la nube** requiere confirmar el descarte de los cambios locales y leer la versión actual desde el servidor. Si no hay conexión, conserva el trabajo local y vuelve a guardar cuando tengas red.

La resolución cubre borradores editables del propietario. No combina automáticamente trazados ni archivos. Si el original ya está en revisión o dejó de existir, la aplicación detiene la escritura. El recorrido GPS permanece en el historial. Los detalles técnicos están en [DATABASE.md](DATABASE.md).

## Cobertura frente al plan

| Compromiso | Estado en esta rama | Cómo comprobarlo |
| --- | --- | --- |
| RF-38, desvío automático | Implementado en seguimiento activo | `field_flow.py` simula una salida del trazado y el regreso sin red |
| RF-39, equipo | Implementado en ficha y descarga | `field_features.py` marca, sale y vuelve a entrar |
| V1.1, perfil y dificultad | Implementado en planificación, ficha, descargas, resumen y detalle de actividad según las muestras disponibles | Importar un GPX y reabrirlo en otra sesión |
| V1.1, datos incorrectos | Flujo de envío y cierre implementado | Cuenta de usuario y cuenta administradora en Firebase local |
| V1.1, sincronización avanzada | Parcial, cubre conflictos de borradores y la protección frente a sobreescritura | Dos sesiones editan la misma ruta |
| RF-40, comparador V2 | Primera entrega para dos rutas | Seleccionar dos resultados filtrados y abrir sus fichas |
| Estadísticas avanzadas V2 | Primera entrega con periodos y gráfico de las últimas salidas | `field_features.py --history` y pruebas de aislamiento por cuenta |

## Pendientes de entrega

1. Revisar y desplegar las reglas con la base nombrada del proyecto, validar permisos con ambos roles, índices, Storage y una segunda cuenta de prueba en el destino.
2. Verificar en Android y iPhone físicos GPS con bloqueo, batería, permisos, cámara y fotos, mapas tras reinicio en modo avión, compartir GPX y lectores de pantalla. En iPhone se requiere una aplicación firmada para probar el GPS en segundo plano. La prueba web en WebKit no lo acredita.
3. Hacer la revisión visual del equipo y registrar la aceptación por historia. Se mantienen los porcentajes de [USER_STORIES.md](USER_STORIES.md).
4. Siguen para fases posteriores las invitaciones a rutas privadas, clima y transporte (RF-41), SOS avanzado (RF-44) y la eventual integración de MapLibre Native. El alcance vigente excluye el mapa de áreas sin ruta (RF-24), el circuito editorial completo (RF-33 a RF-35), las audioguías (RF-42) y las funciones sociales (RF-43).

[Pruebas reproducibles](../scripts/qa/README.md) · [Backlog](BACKLOG.md) · [Guía para iPhone](IPHONE.md) · [Informe original de V1](Informe_Trekking_V1.md)
