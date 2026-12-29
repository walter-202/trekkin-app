# Trekkin Bolivia · Mapas, GPS, cámara y sincronización

## Hoja de pruebas de V1.1 · 28 de diciembre de 2026

Base de trabajo `8f3335c`. Cuentas ficticias y emuladores de Auth, Firestore y Storage. Las coordenadas, alturas y horas de la prueba son sintéticas. Las velocidades de las capturas reflejan la reproducción acelerada. En las pruebas de interfaz se limitaron las solicitudes a recursos locales. Por eso se ven imágenes de reserva y áreas de mapa online sin fondo. La verificación de cobertura del mapa local se hizo por separado en la ruta descargada de Obrajes.

| Evidencia | Resultado comprobado |
| --- | --- |
| Chromium, 390 × 844 | Comparar dos rutas, guardar la lista de nieve y campamento, recuperar su casilla marcada, validar y enviar un reporte y cerrarlo como administrador. |
| WebKit, 320 × 640 | El mismo flujo de comparación, equipo, reportes, edición simultánea e historial se completó sin desplazamiento horizontal de la página. La copia de QA usó sondeo largo para Firestore. |
| Perfil en el editor | Un GPX de 10 puntos y 2 km conservó su intervalo de 3420 a 3480 m al abrirlo en otra sesión. |
| Conflictos de planificación | Se comprobaron dos colisiones. La primera produjo un segundo borrador privado. En la segunda se descartó el cambio local con confirmación y se recuperó la edición del otro navegador. |
| Entrega del trazado | Tras grabar y solicitar revisión desde Chromium, una sesión independiente encontró la copia entre los borradores y confirmó que el original ya no era editable. |
| Equipo e historial | Se comprobaron la recuperación de una marca tras volver a la ficha y los controles para todo el historial, 7 y 30 días. La suite de dominio cubre cuentas distintas y periodos anteriores. |
| Modo sin conexión en Chromium | Arranque con el navegador sin red, mapa local con zoom y arrastre, desvío simulado de 145 m y retirada del aviso al regresar. Se exportaron ocho posiciones y se comprobó una sola subida de GPX al emulador al recuperar la red. |
| Regresión | Catálogo en 320, 390 y 1280 px, acceso por enlace, recuperación de dos tramos y reexportación idéntica del GPX. En cinco escenarios por motor, Chromium y WebKit restauraron el foco y la posición de la lista con una diferencia de 0 px en las diez pruebas. |

[Cómo repetir las pruebas](../scripts/qa/README.md) · [Alcance y límites](CAMPO_V11.md). El uso con la pantalla bloqueada, la precisión real del GPS, la batería y la cámara siguen pendientes de aceptación en dispositivos físicos.

La comprobación estática de TypeScript, los 35 comandos encadenados por `npm test` y los 20 controles de Expo Doctor terminaron correctamente. Expo exportó los paquetes JavaScript de iOS, Android y web. Para instalar en dispositivos físicos sigue haciendo falta una compilación firmada.

## Antecedentes del 27 de diciembre

Revisión del 27 de diciembre de 2026 sobre la rama `work`. Pruebas en Chromium 156, con perfiles temporales y datos ficticios. La interfaz móvil se probó en una ventana de 390 × 844 con escala 2. Auth, Firestore y Storage corrieron en emuladores locales. La ubicación y la cámara se simularon. No se publicó una versión ni se modificó el servicio de producción.

## Qué se comprobó

| Caso | Resultado y evidencia |
| --- | --- |
| Arranque sin red | Tras descargar cinco paquetes se cerró Chromium y se abrió de nuevo con la red desactivada. El service worker atendió el arranque y la recarga. Cada ruta mostró su trazado y cartografía local. Capturas 07–09 y 18–23. |
| Pausa de descarga | La descarga de Obrajes conservó el avance, recibió HTTP 206 al reanudar y validó tamaño y SHA-256. Se probaron cancelación de borrado, archivo local dañado y borrado confirmado. Con el mapa dañado se conservó la traza GPX y apareció el aviso. Capturas 06, 17, 24 y 25. |
| Ruta guiada | Con la sesión ya iniciada se abrió la ruta desde Descargas, se preparó la actividad y se registraron 6 puntos y 0,09 km sin red. Al finalizar antes del destino quedó «Incompleta» y se pudo exportar. Al reconectar se observó una subida HTTP 200 en 1,43 s. Es una medición local, sin garantía de latencia. Otro perfil de navegador recuperó el mismo GPX de 1.352 bytes. Capturas 26–30. |
| Permisos y navegación | El arranque sin red no intenta crear perfiles por una ausencia de datos en caché. Tras cerrar sesión, un visitante puede consultar la descarga y ve el requisito de acceso para grabar. Tras cerrar una actividad se puede escoger otra. Capturas 31 y 34. |
| Grabación libre | Se registraron 8 puntos en dos tramos de 5 y 3. Moverse durante la pausa quedó excluido de los 107 m. La primera subida recibió un 403 inducido en el navegador. El reintento manual recibió un 200 y otro navegador recuperó los 1.593 bytes exactos por GET. Capturas 10–15. |
| Segundo plano | Se ejecutó la tarea registrada con Expo contra SQLite real y servicios nativos simulados. Se comprobaron 422 posiciones en una ruta guiada, recuperación de estado, permisos, cambio de cuenta, pausa y descarte de duplicados. La prueba libre preservó 8 puntos en 3 tramos. [Matriz de GPS y pruebas físicas](BACKGROUND_GPS.md). |
| Cámara y galería | Se probaron permiso denegado, cancelación, cierre de vídeo, JPEG de cámara virtual, PNG de galería, parada con coordenadas y lectura tras recarga. Se compararon los bytes de ambas fotos. Permanecen en el dispositivo, incluidas sus referencias. Capturas 01–05. |
| Motor del mapa | El documento de la WebView se ejecutó dentro de Chromium, con el puente de archivos simulado y la red desactivada. Se observaron 8 lecturas parciales del PMTiles y cero solicitudes HTTP desde ese documento. Capturas 16 y 32–33. La aplicación completa puede intentar reconectar con Firebase. |

## Cómo reproducirlo

- Verificación automatizada con `npm run lint`, `npm test`, `npx expo-doctor` y `npx expo export --platform all`. La batería incluye 33 archivos de pruebas TypeScript y dos pruebas del generador de caché web. La exportación genera paquetes JavaScript o Hermes. No instala un APK ni un IPA.
- [Guiones de Playwright](../scripts/qa/README.md) para el recorrido público y la actividad guiada desde Descargas. La prueba local requiere una exportación de QA con los emuladores y las rutas preparadas. No se incluyen credenciales.
- Para arrancar la web sin conexión, usar `npm run export:web`, servir el contenido de `dist` desde la raíz por HTTPS o localhost y abrirlo una vez con red. Deben estar disponibles IndexedDB, el service worker propio de Trekkin y los datos de ese perfil. Las llamadas a las API, los datos de usuario y las fotos quedan fuera de la caché del service worker. Los mapas y las fotos se guardan por separado. La eliminación de datos del navegador también elimina las copias locales.
- En web se necesita la pestaña visible y la pantalla encendida para grabar. Antes de salir, abrir la descarga sin red y comprobar el área disponible. Los cinco paquetes usados en QA contienen cartografía de OpenFreeMap y puntos de ejemplo del proyecto. No son recorridos validados para navegación de montaña.

## Qué falta para certificar

1. Probar con compilaciones nativas en Android e iOS físicos el arranque en modo avión, lecturas del dispositivo, bloqueo, reanudación, cierre forzado y consumo de batería. Expo Go por sí solo no acredita GPS con pantalla bloqueada.
2. Verificar la cámara, permisos, galería, adjuntos GPX y persistencia tras reinicio en ambos sistemas. Las fotos de HU-12 siguen siendo locales. Storage sincroniza el GPX y distribuye los paquetes de rutas.
3. Verificar en un entorno de destino las reglas y la configuración de Storage. Para las referencias cruzadas, el emulador usó la base predeterminada. El proyecto mantiene la base con nombre y requiere validar esa integración antes de publicar. No se desplegaron reglas.
4. Completar la revisión humana del cambio y la prueba de campo de HU-11 antes de cambiar los porcentajes formales de las historias.
