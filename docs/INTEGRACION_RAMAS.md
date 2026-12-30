# Integración de las ocho ramas de Trekkin

El 29 de diciembre de 2026 se revisaron las ocho puntas que entraban en conflicto con `main` en `a42e467`. Las ramas compartían parte del trabajo. Entre todas aportaban 41 commits que aún no eran antecesores de esa versión de `main`. Los ocho merges conservan los autores originales y adaptan los cambios al modelo de datos y a la navegación vigentes.

## Qué pasó con cada rama

| Rama y versión revisada | HU | Resolución |
| --- | --- | --- |
| `beymar` · `8e179f6` | 06, 07, 08, 09 | Repetir desde el historial abre la preparación sin activar el GPS. Se usa el paquete guardado cuando existe. Un trazado personal solo está disponible para su dueño. Se integraron terreno, clima y notas en borradores, el seguimiento opcional del GPS, la vibración por desvío y la recepción de GPX en Android. |
| `Mauricio` · `3c4d2d0` | 03, 13 | Se recuperaron origen y destino en la tarjeta y la altura máxima con lecturas parciales. Continúan el acceso como visitante, la búsqueda, los filtros y el orden del catálogo actual. |
| `monje` · `325d01a` | 05 | Se conservan el identificador completo y la duración exacta al compartir. Un fallo de copia se comunica y permite reintentar. Un archivo local no se interpreta como enlace de ruta. |
| `Cristian` · `95b69d0` | 08 | Se mantuvo la grabación libre independiente. El ritmo redondea los minutos correctamente. Se distingue la ausencia de altitudes de una subida nula y se respetan las pausas. |
| `cruz` · `33e5f92` | 08 | Se recuperaron velocidad, ritmo, desnivel y diagnóstico de lecturas en vivo. Se conservaron SQLite, la primera posición válida, la vista completa del trazado y la posibilidad de mover el mapa. |
| `Tapia` · `579bbf9` | 06 | La guía, las paradas, el historial y el resumen ya tenían equivalentes en la versión actual. Se corrigió la visita automática que podía producir una posición GPS descartada y se añadió una prueba. |
| `wilfredocusi-hu04` · `0747037` | 04 | Se mantuvieron la estimación, descarga, consulta y lista con los paquetes GPX y PMTiles actuales. Se comprobó la reapertura de la ruta descargada desde el historial con la red cortada. |
| `nyls` · `5648367` | 07 | Se recuperó la inserción ordenada, el arrastre y borrado por punto y un historial de diez operaciones, incluida la limpieza. Se conservaron el guardado local y el control de versiones del borrador. |

## Decisiones de integración

- Se conserva el proyecto EAS actual y el envío privado del GPX a Storage. Se excluyeron el envío a una API externa, la publicación directa desde el historial y el borrado de una ruta compartida desde una actividad personal. Publicar requiere el flujo de revisión y los archivos de ruta válidos.
- El selector de archivos sigue disponible. En una compilación Android propia, un proveedor que entregue un GPX mediante `content://`, con tipo `application/gpx+xml` y permiso de lectura temporal, puede ofrecerlo a Trekkin. La lectura requiere una sesión, un borrador sin trazado y la acción **Leer e importar GPX**. El límite es de 2 MiB. Un visitante debe iniciar sesión y volver a abrir el archivo.
- Los campos `terrainType` y `weather` son opcionales. Las notas se guardan en `description`. Antes de editar estos campos en producción hay que desplegar las reglas de Firestore en la base correspondiente. La integración en Git no cambia las reglas activas del servicio.
- El seguimiento del GPS es opcional. Al salir de ese modo se vuelve a encuadrar el recorrido una vez. La alerta de desvío aprovecha el margen de distancia existente y emite una vibración al entrar en alerta en la aplicación nativa.

## Evidencia y límites

La comprobación local incluyó TypeScript, los 35 comandos de `npm test`, los 20 controles de Expo Doctor y la exportación de los paquetes Hermes para Android e iOS. Se inspeccionaron los proyectos generados por Expo, el manifiesto Android y los permisos iOS. El módulo Android se compiló contra el SDK 37 y se ejecutaron 18 comprobaciones JVM del filtro y del límite de lectura.

| Prueba | Resultado observado |
| --- | --- |
| Catálogo y acceso | Navegación a 320, 390 y 1280 píxeles. Giro y conservación de campos en Chromium y WebKit. |
| Transiciones | Ambos motores conservaron el foco y la posición al regresar. Se probaron movimiento normal y reducido, pantalla compacta, cambio de preferencia y ausencia de la API. |
| Compartir | Enlace íntegro al iniciar sesión, volver y recargar. Se verificaron el fallo de portapapeles y un segundo intento correcto. |
| Guía sin red | Tras reiniciar el navegador se abrió el paquete, se hizo zoom, se desplazó el mapa, se alternó el centrado y se comprobó el aviso de desvío. Ocho posiciones y una subida a Storage local al reconectar. |
| Grabación libre | Se recuperó desde otra sesión un GPX de ocho puntos en dos tramos idéntico al exportado. Se comprobó la repetición privada sin arrancar otra grabación. |
| Plan y conflictos | Se editó el trazado, se recuperó un borrador local y se probaron las dos resoluciones de versiones concurrentes en Chromium y WebKit. |
| Cuenta, fotos y administración | En WebKit se verificaron perfil, validaciones, filtros de usuarios, cancelación de acciones de rol y bloqueo, captura simulada, galería y vista de la foto en el historial. |
| Firestore | En Emulator Suite se probaron borradores anteriores, alta y retirada de condiciones, rechazo de valores inválidos, notas de más de 5000 caracteres, cambios de otra cuenta y publicación directa. |

**Incidencia reproducible en WebKit.** Al denegar y luego conceder ubicación, la recarga forzada de la misma pestaña interrumpió dos solicitudes de escucha de Firestore local. El navegador informó dos errores de red durante la recarga. Se recuperó la sesión, se grabaron puntos y se retomó la actividad. La comprobación estricta de consola quedó abierta para ese caso. Al cerrar y volver a abrir la pestaña, la misma prueba terminó sin errores. Chromium completó el cambio de permiso sin recarga.

Se utilizaron cuentas ficticias, GPS y cámara simulados. Las pruebas privadas usaron emuladores de Auth, Firestore y Storage. La referencia a Firestore desde Storage se adaptó a la base local `(default)`. Los procedimientos reproducibles están en la [guía de QA](../scripts/qa/README.md).

Siguen pendientes las pruebas físicas de bloqueo y reanudación, GPS en segundo plano, vibración, permisos del sistema, cámara real, apertura de archivos externos y modo avión en teléfonos. Estas comprobaciones de navegador y compilación no cierran por sí solas la aceptación de las HU.
