# Pruebas móviles de Trekkin · 28 de diciembre de 2026

## Trekkin 1.0.1 · Compilación 2

El usuario dispone de un iPhone. El APK es una entrega para Android. La versión web se puede añadir a la pantalla de inicio de iOS cuando está servida en HTTPS. Para que guarde datos en el contexto correcto, primero añade la web a Inicio y ábrela desde el icono. Después descarga la ruta en esa misma sesión y confirma que aparece en Descargas. Mantén la pantalla encendida mientras grabes en el navegador. En iOS, cada instalación puede tener su propio espacio de almacenamiento y el sistema puede liberar datos locales.

### Qué cambió

- La ubicación inicial y la grabación en Android sin Google Play Services habilitados usan el GPS del sistema. La captura bajo bloqueo necesita ubicación precisa y permanente. El servicio de Trekkin muestra una notificación y guarda los puntos en SQLite. La recuperación se limita a la misma cuenta y actividad. Si la recuperación falla durante un cambio de cuenta, se detiene la suscripción previa. Ver [GPS y persistencia](BACKGROUND_GPS.md).
- En iOS y en Android con servicios de Google se mantiene la integración de Expo. Las pantallas de grabación y preparación ofrecen abrir Ajustes si se ha denegado la ubicación.
- Cuando WebGL no está disponible, el visor vectorial dibuja el mapa del archivo PMTiles y el GPX. Permite tocar para consultar coordenadas, hacer zoom, desplazar la vista, volver al recorrido y centrar la posición cuando se dispone de ella. Se limita a cuatro teselas por vista. Una zona sin datos se identifica como tal. El zoom sobre una descarga no genera detalle cartográfico nuevo.
- En WebKit se reprodujo un error de lectura de Blob al cortar la conexión. Las descargas nuevas indexan el mapa en bloques binarios de 256 KiB. Se verificaron la lectura de diez rangos, cruces de bloque, fin de archivo, GPX, sustitución, rechazo de una generación antigua y borrado selectivo. Los paquetes antiguos conservan su formato. Si una descarga previa pierde el fondo al apagar la red, vuelve a descargarla con conexión.
- La exportación web incluye manifiesto para la pantalla de inicio, idioma y el icono de la aplicación. El service worker guarda nueve recursos de la aplicación identificados por su huella. Los mapas se administran desde Descargas. No se incluyen respuestas de cuentas o de Firebase en ese caché de inicio.

### Validación común

El conjunto de pruebas del proyecto, TypeScript y las 20 comprobaciones de Expo Doctor pasaron. Los cinco paquetes locales se comprobaron en ocho encuadres cada uno, con y sin descompresión nativa. La prueba de catálogo público usó el servidor configurado en la aplicación, en modo visitante. Las pruebas de escritura, recuperación, mapas y sincronización emplearon una cuenta ficticia con emuladores de Firebase. En Chromium se probó el arranque en frío sin red, el cambio de escala y el arrastre sobre el mapa, exportación y una sola subida del GPX a Storage local. Otro recorrido comprobó error de subida, reintento y recuperación de un archivo idéntico en una sesión nueva.

### iPhone y Expo

La conexión a Expo permite consultar el proyecto `@walter_202/trekking-app`. En el momento de la revisión no había compilaciones de iOS ni una sesión activa de simulador iOS. Se preparó el perfil `ios-simulator` en `eas.json`. Ese destino sirve para probar con un simulador y no permite instalar el paquete en el teléfono. Se generó el proyecto nativo y se verificaron 17 condiciones de versión, permisos y módulos, incluidas las tres comprobaciones específicas de Android. La exportación de iOS generó el paquete Hermes. La configuración de iOS y la ejecución de WebKit en Linux no acreditan una instalación iOS nativa. El registro con el teléfono bloqueado, las solicitudes del sistema de Apple, la cámara física y la autonomía requieren validación física. Ver [pruebas en iPhone](IPHONE.md).

## Registro anterior · Versión 1.0.0

Esta revisión cubre la grabación de recorridos, las fotos de las paradas y la apertura de paquetes de mapas locales. La validación de campo exige comparar el trazado con un recorrido conocido, repetir la captura de fotos y medir la continuidad y el consumo con la pantalla bloqueada en teléfonos reales.

### Revisión común

- TypeScript sin errores, `npm test` con 34 comandos encadenados y 20 de 20 comprobaciones de Expo Doctor. La compilación usa Expo SDK 58, React Native 0.88 y Hermes.
- La nueva lógica de ubicación deja de aceptar posiciones enviadas mientras se está en pausa, comprueba el permiso persistente al volver de Ajustes y avisa de lecturas aproximadas. Al reanudar, se abre un tramo distinto en el GPX.
- Ocho suites cubrieron el ejecutor de ubicación, store, persistencia y exportación. Cinco contabilizaron 96 casos y las otras tres agruparon aserciones de integración. Las ejecuciones con `EXPO_OS=android` y `EXPO_OS=ios` usaron respuestas simuladas de Expo y SQLite en memoria. Las muestras recibidas se filtran, ordenan y guardan. La entrega por los sensores con la pantalla bloqueada requiere una comprobación adicional.
- La cámara pide permiso al pulsar el botón. Si el sistema ya impide volver a pedirlo, la pantalla ofrece Ajustes y conserva la opción de galería. Android puede recuperar el resultado que quedó pendiente al recrearse la actividad. Se comprueban la cuenta y la grabación y se requiere confirmar la parada antes de guardarla. `checkpoint_photo.test.ts` cubre el flujo con dobles del selector y del almacenamiento.
- El mapa local conserva el par PMTiles y GPX de la misma descarga al cambiar el contenedor de iOS. Si falta el GPX, el estado informa del problema y evita presentar el trazado de vista previa como archivo descargado.

### Android 11 en el emulador

El emulador AOSP de 540 × 1008 px ejecutó Trekkin con Android 11, API 30, x86_64 y Android System WebView 83. La primera instalación permitió detectar dos problemas de arranque. Corregimos el gráfico de inicio y el estado del catálogo para que ofrezca Descargas cuando Firestore no tiene datos en caché y el servidor es inaccesible.

- **Permisos del sistema.** En una instalación nueva, ubicación aproximada, precisa, permanente y cámara estaban denegadas. Con ADB se verificaron la concesión en uso, el acceso permanente y la cámara. Tras revocar cámara y segundo plano, la ubicación en uso permaneció concedida. La pantalla de Ajustes y las salidas de Android documentan estos estados.
- **Descarga.** La compilación interna inició sesión con una cuenta ficticia y mostró cinco rutas de Firebase local. Con el modo avión ya activo, los servicios Auth, Firestore y Storage eran accesibles a través de tres puertos de ADB. Se confirmó una descarga de 1,2 MB con el mapa y el GPX de Obrajes.
- **Aislamiento.** Se forzó el cierre de Trekkin y se retiraron los tres enlaces locales. La lista de redirecciones quedó vacía, el modo avión estaba activo, el wifi apagado y la ubicación encendida. La ruta persistió después del arranque en frío. En esta primera versión, el visor interactivo no abrió la base y el dibujo de respaldo del GPX era demasiado pequeño.
- **Ubicación.** Se introdujo una coordenada de prueba con el emulador. El proveedor de ubicación de Google devolvió `SERVICE_INVALID` en la imagen AOSP sin Play Services. La app mostró un aviso y un reintento. El segundo emulador con servicios de Google tuvo cuatro reinicios del sistema durante las pruebas sin aceleración KVM. No se acreditó la entrega de posiciones bajo bloqueo en ningún dispositivo.

### Resultado al instalar el APK de entrega

Se actualizó la instalación del emulador con el APK firmado de 60.068.610 bytes. La huella SHA-256 calculada dentro de Android coincidió con la del archivo de entrega. Sin conexión y sin iniciar sesión en el proyecto de producción, el catálogo ofreció **Ver descargas**. La lista conservó Obrajes y el detalle dibujó calles, trazado, inicio y fin desde el archivo local. Se comprobó nuevamente que seguían activos el modo avión y la ubicación, con el wifi apagado y sin enlaces de redirección al equipo.

En WebView 83 el visor interactivo no se inició. La vista estática funcionó en el APK de entrega. Las imágenes `11-trazado-antes.png` y `final-04-mapa.png` en la carpeta Android de las evidencias permiten comparar el mismo paquete. El mapa interactivo y el seguimiento de la posición se probaron con el visor aislado en Chromium. Sigue pendiente su comprobación en una WebView reciente, en iOS y en campo.

### Cámara en Android

Para aislar la cámara del error del proveedor de Google, se generó una segunda variante interna que suministra una posición ficticia a la grabación en primer plano. La solicitud de permisos, Expo Image Picker y la aplicación de cámara de Android siguieron el flujo nativo. Esta variante conserva la sesión de prueba y no forma parte del APK de entrega.

Se inició la grabación con acceso a ubicación en uso y sin permiso de segundo plano. En **Nueva parada** se introdujo «Mirador» en la categoría Vista. Se rechazó la primera solicitud de cámara. La aplicación conservó el contenido, explicó el rechazo y ofreció galería o reintento. Se repitió la operación y se concedió el uso de cámara mientras la aplicación está activa. Se abrió la actividad del sistema `android.media.action.IMAGE_CAPTURE` y se fotografió el patrón virtual del emulador. Al confirmar, Trekkin volvió a la misma parada con la vista previa de la imagen. Al guardar, la lista mostró «Mirador» como visitada, también después de pausar. El ensayo no acredita la calidad de la cámara física, la recuperación tras la destrucción de la actividad ni la sincronización de esa foto entre teléfonos.

### Mapas sin conexión

El banco abrió por separado Obrajes, Takesi, El Choro, Condoriri y Valle de las Ánimas en Chromium sin red. Usó el HTML de la WebView de Trekkin con MapLibre y PMTiles locales y con el puente de lectura de archivos simulado. Se verificó la integridad de los diez archivos. Los cinco mapas dibujaron la base y el trazado, recibieron una posición de prueba y devolvieron coordenadas de un toque. Una lectura inicial fallida, un fallo parcial y un encuadre sin cobertura se informaron sin declarar el mapa disponible. Los ocho casos terminaron sin solicitudes HTTP o HTTPS. Otras cinco comprobaciones verificaron los adaptadores TypeScript con dobles de Expo, React Native y Storage.

Cuando el motor interactivo no inicia, el detalle de Descargas ahora encuadra la geometría del GPX, lee hasta cuatro teselas directamente del mismo archivo local y dibuja una vista estática con SVG. Si el archivo está dañado, excede los límites o no hay cobertura, se conserva el trazado y se informa la limitación. La vista estática no habilita la navegación interactiva. Se probaron los cinco archivos y los casos de error. El detalle del catálogo comparte la espera, recuperación y reintento del visor de actividades.

En otra prueba completa sobre la exportación web, Chromium se reinició sin acceso a red después de la descarga. Se abrió la ruta, se registraron seis posiciones de prueba, se exportó el GPX y se comprobó una sola subida al emulador de Storage al recuperar la conexión.

Los GPX simplificados del banco sirven únicamente para las pruebas. Las capturas del visor aislado documentan la representación sin red. La disponibilidad de los paquetes publicados depende de los archivos, permisos y manifiestos de cada ruta en Firebase.

### APK de Android

La compilación local `assembleRelease` produjo la versión 1.0.0 de `com.walter202.trekkingapp` para arm64-v8a y x86_64, con API mínima 24 (Android 7) y objetivo 36. Incluye el bundle Hermes para arrancar sin Metro. Android muestra el nombre «Trekking Bolivia Pro». Se firmó con una clave local de pruebas. El APK pesa 60.068.610 bytes y su SHA-256 es `deeb7c6f3a7991f8eaa044366039ecb4ec35e50b5ae92928451223ec38f2b004`. El teléfono puede rechazar una actualización si una versión anterior usa otra clave. Utiliza un dispositivo de prueba y conserva los datos locales de instalaciones previas.

Se comprobó la firma v2 y v3 con `apksigner`, la alineación con `zipalign -c -P 16 4`, la integridad del ZIP y la presencia del código de la tarea GPS y de recuperación de cámara. El APK de entrega utiliza el proyecto Firebase configurado en el repositorio. Las compilaciones internas para Firebase local y cámara quedan fuera de la entrega. Para pruebas de escritura con la app de entrega, usa una cuenta de prueba del proyecto configurado en el repositorio.

El manifiesto empaquetado declara ubicación aproximada, precisa y en segundo plano, cámara, notificaciones y un servicio privado de tipo ubicación. Las declaraciones de lectura y escritura externa heredadas se limitan a API 32 o anterior. No declara micrófono ni superposición de ventanas. La instalación por sí sola no concede cámara ni ubicación.

### iOS

Se generó el proyecto de iOS con Expo Prebuild sin instalar Pods. Se revisaron 15 condiciones entre el proyecto nativo, las declaraciones de permisos y los módulos de cámara, incluidas tres comprobaciones específicas de Android. Se verificó la ubicación en segundo plano, las explicaciones de permisos en español, el identificador de app y el destino mínimo iOS 16.4. Se excluyeron las solicitudes de micrófono y movimiento. La exportación de iOS terminó y produjo un bundle Hermes. El entorno Linux carece de Xcode y de un iPhone conectado. La firma, la instalación y las pruebas en iOS siguen pendientes.

## Prueba de aceptación en teléfono

Usa una cuenta de prueba con una ruta que tenga ambos archivos publicados y que puedas recorrer de forma segura. Verifica el funcionamiento en cada sistema operativo por separado.

1. **Permisos.** Inicia una grabación. Prueba el rechazo de ubicación, luego concede ubicación en uso. Si el sistema permite elegir precisión, comprueba el aviso de acceso aproximado. Concede ubicación precisa para la prueba siguiente.
2. **Segundo plano.** Tras iniciar, pulsa **Activar segundo plano**. Prueba primero el rechazo, comprueba que la grabación en primer plano siga disponible y luego permite la ubicación siempre en Ajustes. Verifica el indicador o la notificación con la app abierta.
3. **Pantalla bloqueada.** Anota hora y número de puntos, bloquea el teléfono y camina diez minutos. Compara la hora de las posiciones en el GPX con el intervalo bloqueado. Repite al pausar y reanudar. Comprueba que la pausa no suma distancia y que el servicio se detiene al finalizar.
4. **Cámara.** Durante una grabación, crea una parada. Prueba denegar, reintentar, cancelar, adjuntar y guardar. Reabre la actividad y comprueba que la foto corresponde a la parada de esa cuenta. En Android, repite recreando la actividad durante la captura.
5. **Modo avión.** Con conexión, descarga el paquete y espera la confirmación. Activa el modo avión, apaga el wifi y conserva activo el GPS. Cierra y abre la aplicación, entra en Descargas, desplaza el mapa y comprueba base, ruta y posición dentro de la cobertura. No recorras una zona basándote solo en los GPX del banco.
6. **Reconexión.** Termina el recorrido sin red. Restablece la conexión y comprueba subida y lectura de los archivos desde otra sesión de prueba, sin duplicar puntos ni actividades. Registra errores si Storage rechaza la operación.

Conserva versión, modelo, nivel de batería, tiempos, capturas y GPX. Usa los [guiones de control](../scripts/qa/README.md#android-e-ios) y la [guía de GPS](BACKGROUND_GPS.md) para repetir la prueba. Expo Go no permite acreditar la tarea de ubicación en segundo plano.
