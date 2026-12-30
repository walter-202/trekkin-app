# Regresión pública de Trekkin

La prueba usa un perfil de Chromium nuevo y el catálogo público real. Necesita conexión y una primera ruta publicada con dificultad, distancia y duración. Lee los datos de la tarjeta para elegir filtros compatibles e incompatibles. No envía formularios, inicia sesión, descarga mapas ni modifica datos remotos.

Con Python 3.10 o superior, instala Playwright en un entorno separado de la app.

```sh
python3 -m venv /tmp/trekkin-qa
. /tmp/trekkin-qa/bin/activate
python -m pip install playwright
python -m playwright install chromium
```

Si ya tienes Chromium, omite la última línea y usa `--chromium /usr/bin/chromium` al ejecutar la prueba.

Desde la raíz del proyecto, inicia Expo Web con `npm run web -- --port 8094` si aún no está activo. En otra terminal ejecuta

```sh
/tmp/trekkin-qa/bin/python scripts/qa/public_flow.py
```

Puedes elegir otro servidor y guardar capturas fuera del repositorio.

```sh
/tmp/trekkin-qa/bin/python scripts/qa/public_flow.py \
  --url http://localhost:8094/ --screenshots /tmp/trekkin-evidencias
```

La prueba verifica búsqueda, filtros, detalle, acceso para compartir, registro y retorno como visitante. También cubre la recuperación tras una búsqueda vacía, el menú y la navegación a Descargas. Mide controles de al menos 44 × 44 px a 320, 390 y 1280 px de ancho. Con dos o más rutas comprueba la segunda columna en escritorio. Un fallo devuelve un código distinto de cero.

## Giro y acceso en una pantalla compacta

`public_flow.py` comprueba que las cinco pestañas estén disponibles a 320 × 568, que el acceso explique qué acción requiere una cuenta y que el foco vuelva a la pestaña de origen. Revisa que los campos de correo y contraseña tengan texto de 16 px.

Con Expo Web en el puerto 3000 y Playwright instalado, ejecuta las pruebas de giro. Usan el perfil iPhone 14, datos de ejemplo y un formulario incompleto. No crean cuentas.

```sh
python -m playwright install webkit
python scripts/qa/auth_rotation.py --browser webkit
python scripts/qa/auth_rotation.py --browser chromium
```

Usa `--url` para cambiar el servidor y `--executable` para elegir un navegador local. La prueba verifica que se conserven los valores y la aceptación de términos en ambas orientaciones y que el primer error reciba el foco.

## Transiciones y foco del catálogo

Usa una exportación web con varias rutas publicadas, preferiblemente las cinco rutas del emulador. Para ejecutar la segunda prueba instala el motor con `python -m playwright install webkit` y sus dependencias de sistema.

```sh
python scripts/qa/view_transitions.py --url http://localhost:8140/ --out /tmp/trekkin-cr --chromium /usr/bin/chromium
python scripts/qa/view_transitions.py --url http://localhost:8140/ --out /tmp/trekkin-wk --webkit
```

Cada ejecución guarda cinco capturas del regreso y un archivo `transitions.json`. La prueba abre la última tarjeta con Enter y vuelve al catálogo. Comprueba que el foco pase al botón de regreso y vuelva a la tarjeta, que la posición cambie menos de cuatro píxeles y que se limpien los estilos transitorios.

- Con fotos y en lista compacta, comprueba `ready`, `finished` y la coincidencia de los cuatro elementos compartidos cuando el navegador ofrece la API. Verifica que `enabled` sea verdadero en estos dos casos para acreditar la animación.
- Con movimiento reducido desde el inicio, con la preferencia cambiada en caliente o sin API, comprueba que el navegador omita la transición. Al cambiar la preferencia también verifica que desaparezca el movimiento de la tarjeta.
- WebKit de Playwright ejecuta la aplicación web. Las animaciones nativas de Reanimated y el foco con VoiceOver y TalkBack requieren pruebas independientes.

En WebKit con el emulador local de Firestore, el transporte predeterminado dejó el catálogo en espera. Para reproducir la prueba en la copia de QA, importa `initializeFirestore` y sustituye la creación de la base por `initializeFirestore(app, { experimentalForceLongPolling: true }, firebaseConfig.firestoreDatabaseId)` antes de conectar el emulador. Mantén los tres servicios de Firebase en localhost. No se modificó la configuración de producción.

## Recorrido de campo con los emuladores

`field_flow.py` utiliza Chromium, una cuenta ficticia de prueba y el paquete de Obrajes. Crea una actividad en el entorno local. El navegador restringe las solicitudes a localhost y 127.0.0.1.

1. Prepara una copia de QA que apunte exclusivamente a los emuladores con Auth en 9099, Firestore en 8180 y Storage en 9199. Carga una cuenta `@example.test`, su perfil y la ruta publicada «Conexión UNANDES — UCB Obrajes» con sus archivos y manifiesto válidos.
2. Desde esa copia, ejecuta `npm run export:web` y sirve la raíz estática con `python -m http.server 8140 --directory dist --bind 127.0.0.1`. El servidor de desarrollo de Metro carece de arranque en frío sin red.
3. Define `TREKKIN_TEST_EMAIL` y `TREKKIN_TEST_PASSWORD` en el entorno con la cuenta del emulador. En otra terminal ejecuta

```sh
python scripts/qa/field_flow.py --port 8140 --screenshots /tmp/trekkin-campo --chromium /usr/bin/chromium
```

El script reinicia el navegador con su perfil temporal, verifica la respuesta del service worker, abre el mapa local, comprueba que zoom y arrastre cambian el lienzo, registra posiciones simuladas y exporta el GPX antes de reconectar. Comprueba una sola subida a Storage y vuelve al catálogo. Guarda las capturas y el archivo en el directorio indicado. La documentación de pruebas de campo detalla los escenarios complementarios.

## Navegación, recuperación y enlaces estáticos

Con la misma exportación local y las variables de cuenta de prueba anteriores, ejecuta cada comando con un usuario de pruebas dedicado. El primer guion graba una actividad en el emulador. El segundo solo necesita la ruta publicada de Obrajes.

```sh
python scripts/qa/activity_flow.py --port 8140 --chromium /usr/bin/chromium --screenshots /tmp/trekkin-actividad
python scripts/qa/shared_flow.py --port 8140 --chromium /usr/bin/chromium
```

El primer guion corta el acceso a los proveedores externos para probar el esquema del trazado y el reintento de mapa. Sale de la grabación y vuelve desde el aviso en curso y en pausa, fuerza el rechazo de la primera subida local y recupera el GPX en un contexto limpio. Verifica los dos segmentos y compara los bytes del archivo original, el recuperado de Storage y el exportado desde el historial.

El segundo guion copia un enlace de una ruta publicada, abre el portapapeles en una sesión limpia y vuelve a compartir tras el acceso. Comprueba que al salir se limpia la dirección y que funcionan la recarga y el botón Atrás. Los dos guiones restringen las peticiones del navegador a localhost y 127.0.0.1.

## Android e iOS

Estos guiones usan Python 3 sin paquetes externos. Ejecuta el primero desde la raíz del proyecto con `ANDROID_HOME` y Java configurados. Comprueba la firma, la alineación de archivos nativos a 16 KiB, el paquete, el manifiesto, las arquitecturas y la ausencia de indicadores del proyecto local de pruebas en el bundle. La alineación del ZIP por sí sola no acredita compatibilidad del código nativo con todos los tamaños de página.

```sh
python scripts/qa/check_apk.py /ruta/Trekkin-Android.apk
python scripts/qa/check_prebuild.py . /ruta/al/proyecto-generado/ios
```

Para la segunda comprobación se necesita el proyecto generado con `npx expo prebuild --platform ios --no-install` en una copia del repositorio con dependencias instaladas. Inspecciona el proyecto, Info.plist y el módulo de cámara de Expo. La compilación y la ejecución iOS requieren Xcode.

En un emulador Android propio con Google Play Services o en AOSP sin ellos, abre Trekkin e inicia una grabación de prueba con ubicación precisa y permiso permanente. Verifica que aparece el indicador de segundo plano. El guion apaga la pantalla, comprueba que el servicio de Expo o de Trekkin siga en primer plano, envía coordenadas de prueba y despierta la pantalla. Conserva las evidencias en una carpeta nueva. Exporta el GPX desde la actividad y contrástalo con el registro de esa misma ejecución.

```sh
python scripts/qa/background_avd.py --serial emulator-5554 --out /tmp/trekkin-avd
python scripts/qa/background_avd.py --gpx /ruta/a/recorrido.gpx --out /tmp/trekkin-avd
```

El segundo comando requiere al menos dos posiciones interiores distintas registradas durante el bloqueo. Verifica la sincronía del reloj del emulador y del host. Para pruebas de autonomía y continuidad en teléfonos consulta [la guía de GPS](../../docs/BACKGROUND_GPS.md).

### Comprobar el mapa vectorial de respaldo

El caso mínimo fabrica una tesela vectorial en memoria y comprueba su proyección, el control de rangos, la ausencia de cobertura y los errores de lectura. Para incluir los paquetes de referencia, indica el directorio con los cinco subdirectorios `route-*`, cada uno con `basemap.pmtiles` y `route.gpx`.

```sh
npx tsx src/tests/offline_map_fallback.test.ts
TREKKIN_TEST_PMTILES_DIR=/ruta/a/paquetes npx tsx src/tests/offline_map_fallback.test.ts
```

En Android, descarga una ruta, fuerza el cierre de la aplicación y activa el modo avión. Desactiva también wifi y quita las redirecciones de ADB usadas por los emuladores de Firebase. Al abrir la descarga en una WebView sin soporte para WebGL, comprueba el encuadre de inicio y fin y la atribución del fondo. Acerca, arrastra, toca una calle para consultar sus coordenadas y vuelve a centrar. Valida que los cambios de encuadre redibujan las calles desde el archivo local. Si no se leen las teselas, el estado cambia a solo trazado.

## Comparador, perfil, reportes y borradores concurrentes

El script `field_features.py` necesita la exportación web de QA y los emuladores descritos en [Recorrido de campo](#recorrido-de-campo-con-los-emuladores). La copia debe incluir `firestore.rules` actualizado, dos rutas publicadas como mínimo y dos cuentas activas `@example.test`, una con rol `user` y otra con rol `admin`. Define `TREKKIN_TEST_EMAIL`, `TREKKIN_TEST_PASSWORD`, `TREKKIN_ADMIN_EMAIL` y `TREKKIN_ADMIN_PASSWORD` en el entorno de la terminal. El script rechaza cuentas fuera del dominio de prueba y bloquea las solicitudes externas del navegador.

```sh
python scripts/qa/field_features.py --port 8140 --out /tmp/trekkin-v11 --chromium /usr/bin/chromium --record --history
python scripts/qa/field_features.py --port 8140 --out /tmp/trekkin-v11-webkit --webkit --width 320 --history
```

La segunda ejecución requiere WebKit de Playwright. Si la conexión a Firestore se queda esperando en ese motor, se puede habilitar `experimentalForceLongPolling` exclusivamente en la copia de QA y volver a exportar. `--history` necesita al menos una actividad de los últimos siete días para la cuenta. `--record` añade una grabación sintética en Chromium. Las pruebas escriben datos desechables en Firebase local, incluidas copias de planes y reportes cerrados.

| Paso | Resultado esperado |
| --- | --- |
| Elegir dos rutas y consultar la primera | Se muestran las métricas comparadas y abre la ficha A |
| Marcar nieve, noche y un elemento | El control sigue marcado al regresar, también en el árbol de accesibilidad |
| Intentar enviar un aviso vacío y corregirlo | Se ve el mensaje de validación y después el aviso en la cuenta de administración. Desaparece de los abiertos al cerrar |
| Reintentar sin mapa base | El nombre no se borra, Inicio está activo y se puede importar un archivo sin teselas |
| Importar GPX sintético de 10 puntos | Ambas sesiones muestran 3420 a 3480 m de altitud tras guardar y volver a abrir. El editor tiene una sola dificultad activa |
| Guardar sobre una versión modificada | Se conserva una copia independiente. En una segunda colisión se comprueba la recuperación remota con confirmación |
| Grabar y solicitar revisión con `--record` | En la segunda sesión permanece la copia y el original sale de los borradores editables |
| Cambiar los periodos con `--history` | Se puede consultar el resumen de 7 días y cambiar a 30 días y al total |

`field_flow.py` también comprueba la aparición y retirada del aviso de desvío sin red. Para los umbrales, cobertura, datos faltantes, aislamiento de estadísticas, validación de reportes y conflictos ejecuta `npx tsx src/tests/field_features.test.ts`.

## Regresión de las ocho ramas

- En `shared_flow.py`, comprueba los extremos del tramo, un error de portapapeles, el reintento y la persistencia del enlace completo durante el acceso.
- En `field_flow.py`, con el navegador sin red, alterna entre **Centrar en mi ubicación** y **Ver recorrido completo**. Comprueba el aviso de desvío, la subida única al recuperar red y la preparación de una nueva salida desde el historial.
- En `activity_flow.py`, comprueba el diagnóstico en pausa y la repetición de un trazado personal. El GPX recuperado debe conservar puntos y cortes. El botón de inicio debe seguir disponible hasta confirmar.
- En `field_features.py`, valida que terreno, clima y notas pasan a una segunda sesión y que se pueden resolver versiones divergentes.
- En Planificar, fija inicio y fin, inserta dos puntos, selecciona el segundo, arrástralo y comprueba sus coordenadas. Elimínalo, deshaz, limpia y vuelve a deshacer. Guarda y vuelve a abrir el borrador. Comprueba que al comenzar otro plan no se recuperen los puntos del anterior.
- Para repetir las pruebas JVM, usa los dos comandos de `android_gpx.kt` con `ANDROID_JAR` apuntando al archivo `android.jar` del SDK instalado. En una compilación propia de Android, abre un GPX desde un proveedor de documentos. Comprueba cancelación, sesión cerrada, permiso caducado, archivo de más de 2 MiB y borrador con puntos. Solo debe importar en un borrador vacío tras confirmación. Expo Go no incluye este módulo local.
