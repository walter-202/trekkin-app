# GPS con la pantalla bloqueada · HU-06 y HU-08

## Qué puede esperar quien graba

En Android e iOS, inicia una ruta guiada o una grabación libre. Después de conceder la ubicación en uso, Trekkin ofrece **Activar segundo plano** cuando el dispositivo admite esta función. En Android 11 y posteriores, el sistema puede abrir Ajustes. Elige la opción de permitir la ubicación siempre si quieres grabar con la pantalla bloqueada.

El estado **GPS en segundo plano activado** aparece tras comprobar el registro nativo de la tarea. Indica que el sistema aceptó la suscripción. La entrega efectiva de posiciones depende del dispositivo, la señal, los permisos y la política de batería. Si deniegas el permiso adicional, puedes seguir grabando con la app abierta. Si el sistema impide volver a solicitarlo, usa **Abrir ajustes de ubicación**. Al regresar se comprueban los permisos otra vez.

En la web, conserva la pestaña visible y la pantalla encendida. Para verificar el bloqueo en móvil se necesita una compilación nativa con los permisos de `app.json`. Expo Go carece del soporte necesario para verificar este recorrido.

## Qué protege el código

- La app registra `trekkin-background-location` al cargar el módulo. El ejecutor puede recuperar una sesión sin montar la pantalla de seguimiento.
- El acceso al GPS en uso y la autorización adicional se gestionan por separado. Una recuperación en frío no abre diálogos de permisos.
- La cola del store procesa cada lote ordenado por hora, junto con las acciones de pausa, reanudación y cierre. Descarta posiciones anteriores a la última reanudación o cuya hora sea anterior o igual a la última posición aceptada. Las coordenadas tardías no se insertan fuera de orden.
- Android recibe la configuración de servicio con notificación. iOS recibe el indicador de ubicación y la indicación de mantener las actualizaciones activas. No se añade una demora artificial a los lotes.
- SQLite conserva el trazado. La ventana de trabajo contiene hasta 300 puntos. Tras una interrupción, el store revisa el último número de secuencia y recupera las filas nuevas. Si una lectura del trazado falla, la app evita finalizar con solo la ventana parcial.
- La pausa detiene los sensores después de persistir el estado. Al reanudar, la primera posición válida abre otro tramo. La distancia de la pausa queda excluida incluso si el usuario se movió más de 400 m. El primer punto de cada tramo posterior lleva la marca local `segmentStart`. El mapa usa trazados separados y el archivo GPX exporta un bloque `<trkseg>` por tramo. Las actividades antiguas sin marcas conservan un solo tramo.
- Al cambiar de cuenta se pausa la grabación de la cuenta anterior. La sesión ya archivada no se reactiva aunque quedara una cabecera antigua tras un cierre inesperado.

## Android sin servicios de Google desde 1.0.1

Expo enlaza el módulo Android de `modules/trekkin-gps` al compilar. En teléfonos sin Google Play Services habilitados, las consultas puntuales y el seguimiento en uso pasan por `LocationManager`. Con ubicación precisa y permiso permanente, `TrekkinGpsService` mantiene una notificación durante el registro. Cuando se suspende la interfaz, el servicio escribe las muestras en SQLite, dentro del espacio privado de la app y fuera de las copias de seguridad automáticas. La clave identifica cuenta y actividad.

Al volver al primer plano se procesan lotes de hasta 128 posiciones ordenadas por hora. El acuse se produce al terminar de procesar el lote. Si el procesamiento falla, se puede reintentar. Un fallo de recuperación durante un cambio de cuenta detiene la escucha anterior. El proveedor habitual de Expo se conserva en iOS y en Android con los servicios de Google habilitados. Una instalación de Expo Go carece del módulo local.

## Prueba reproducible

Con dependencias instaladas y Node 24, desde la raíz del proyecto se pueden ejecutar estas comprobaciones.

```sh
npx tsx src/tests/background_location.test.ts
npx tsx src/tests/activity_store.test.ts
npx tsx src/tests/activity_store_sqlite.test.ts
npx tsx src/tests/activity_track_db.test.ts
npx tsx src/tests/track_formats_hu7_hu8.test.ts
npm run lint
```

La prueba usa el ejecutor que la app entrega a Expo, el store de producción y el esquema SQLite real en memoria mediante `node:sqlite`. Simula los enlaces nativos de TaskManager, ubicación, almacenamiento de clave y valor y nube. No requiere conexión ni escribe en Firebase.

| Caso reproducido | Comprobación |
| --- | --- |
| Permisos denegados, acceso desde Ajustes y reentrada simultánea | El GPS en uso sigue disponible al rechazar el permiso adicional. Solo hay una suscripción por proveedor. |
| Grabación libre | 8 puntos únicos archivados en orden, con lotes repetidos, desordenados y tardíos. El GPX se vuelve a leer y conserva 3 tramos de 5, 1 y 2 puntos. |
| Migración SQLite | Se actualiza de la versión 1 a la 2 sin perder filas previas y se repite la migración para comprobar que no duplica la columna. |
| Recuperación | Se restaura el estado desde la cabecera y SQLite tras vaciar el estado de sesión en memoria, incluso si falló la última escritura de cabecera. |
| Pausa, reanudación y cambio de cuenta | Sin escrituras durante la pausa. Una nueva posición a más de 1 km abre un tramo sin sumar el salto. |
| Ruta guiada | 422 posiciones distintas tras superar la ventana de 300, incorporar una fila SQLite de otra ejecución simulada y retirar el permiso adicional. |
| Finalización | Se ignoran callbacks posteriores y una cabecera antigua no reabre la actividad guardada. |

## Verificación física pendiente

Repetir en Android e iOS con una compilación de desarrollo o distribución que incluya `expo-location` y `expo-task-manager`. Registrar versión de la compilación y del SO, modelo, modo de batería y permisos. Usar una cuenta y una ruta de prueba.

1. Iniciar una ruta guiada con ubicación en uso. Denegar el segundo plano y comprobar el aviso. Activarlo desde Ajustes y verificar el estado al volver.
2. Guardar una captura de **Ver detalles** con el número de puntos. Bloquear el teléfono y recorrer un tramo reconocible durante 10 minutos. Desbloquear y comparar puntos, horas y trazado. Repetir con grabación libre.
3. Pausar, desplazarse y reanudar. Comprobar que el tiempo y la distancia no incorporan la pausa. Repetir sin datos móviles.
4. Probar por separado la suspensión en segundo plano, el cierre de la app por el SO y el cierre forzado por el usuario. El sistema puede detener las entregas tras terminar la app. Al reabrir, verificar la última posición conservada y documentar cualquier intervalo sin muestras.
5. Finalizar, comprobar el cese del indicador o notificación y contrastar los puntos guardados con el GPX exportado. Repetir con una salida prolongada y registrar consumo de batería, memoria y continuidad.

La prueba automatizada demuestra el tratamiento de las lecturas entregadas a JavaScript. La recepción real con pantalla bloqueada, el comportamiento ante la terminación del proceso y la autonomía siguen pendientes de evidencia física.
