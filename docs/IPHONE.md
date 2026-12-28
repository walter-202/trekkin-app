# Probar Trekkin en iPhone

Para probar el GPS con la pantalla bloqueada usa una **compilación nativa de iOS**. La app web de Safari necesita la pestaña visible para recibir posiciones. Expo Go sirve para inspeccionar pantallas, pero carece de los permisos personalizados de esta compilación. Una sesión de Expo abierta por sí sola tampoco instala una aplicación en iPhone.

## Preparar la app en Mac

Necesitas macOS, una versión actual de Xcode compatible con tu teléfono, Node 24, npm, CocoaPods y Python 3.9 o posterior. El destino mínimo del proyecto es iOS 16.4. Abre Xcode una vez para instalar sus componentes. Descomprime una copia limpia del proyecto, abre Terminal en la carpeta donde está `app.json` y ejecuta el siguiente comando.

```bash
bash scripts/qa/ios.sh prepare
```

El guion instala dependencias con `npm ci`, revisa TypeScript, genera el proyecto de iOS, comprueba la versión, los permisos y los modos de segundo plano, instala los pods y abre el workspace de Xcode. Necesita internet para descargar dependencias. No pide credenciales, publica la app ni inicia una compilación remota. Se detiene si detecta una carpeta `ios` o `node_modules` previa para conservar el trabajo existente.

1. En Xcode elige el proyecto y el destino **TrekkingBoliviaPro**. Selecciona el iPhone conectado y acepta la relación de confianza. Si el teléfono lo pide, activa **Ajustes → Privacidad y seguridad → Modo de desarrollador**.
2. Para instalar en un iPhone real, Apple exige una firma válida. Elige tu equipo en **Signing & Capabilities → Team** con la cuenta configurada localmente en Xcode. Si tu equipo no tiene registrado el identificador del proyecto, usa uno propio únicamente en la copia de prueba. En el simulador de iPhone puedes omitir la firma de dispositivo.
3. En **Product → Scheme → Edit Scheme → Run → Info** selecciona **Release**. Así la aplicación incluye su código y puede arrancar desconectada de Metro. Pulsa **Run**. Tras instalarla, detén la ejecución de Xcode y abre Trekkin desde la pantalla de inicio para medirla sin depurador.
4. Para repetir solo la comprobación de los archivos generados, usa `bash scripts/qa/ios.sh check`. Si falló la descarga de pods, puedes continuar con `(cd ios && pod install) && open ios/*.xcworkspace`.

El perfil `ios-simulator` de `eas.json` también permite preparar una aplicación para Simulator mediante EAS. El comando `eas build --platform ios --profile ios-simulator` envía el proyecto a Expo y puede consumir cuota. Es opcional, no se ejecuta en el guion local y el resultado sirve exclusivamente para Simulator. Para instalar una compilación interna en un iPhone mediante EAS se usa el perfil `preview` con la firma de Apple y el dispositivo registrado.

## Ensayo de campo

Usa una cuenta de pruebas y una ruta en un lugar seguro. Una actividad guardada puede sincronizarse al volver la red. Las fotos de paradas quedan en el dispositivo. Conserva el GPX y las capturas de forma privada porque pueden incluir ubicación e identidad.

| Momento | Acción | Evidencia que debes revisar |
| --- | --- | --- |
| Antes de salir | Inicia sesión con conexión, descarga una ruta que incluya mapa y GPX y ábrela desde Descargas. | Se muestran el mapa base, el trazado y las paradas. |
| Sin internet | Cierra la app antes de iniciar el recorrido. Activa modo avión, apaga también el wifi y abre de nuevo la descarga. | El fondo conserva caminos y referencias al mover el mapa. Si aparece una vista estática, registra esa diferencia. Un trazado aislado no demuestra cobertura del mapa. |
| Permiso en uso | Inicia el recorrido y deniega la ubicación. Toca **Abrir ajustes de ubicación**. En la app de Ajustes elige **Al usar la app** y activa **Ubicación precisa**. Vuelve a Trekkin. | Aparece una posición y puedes iniciar el recorrido. Con precisión reducida, revisa el aviso de lecturas descartadas. |
| Segundo plano | Durante la grabación toca **Activar segundo plano**. Elige **Siempre**. Si antes elegiste **Permitir una vez**, iOS puede omitir el segundo diálogo. Cambia el permiso desde Ajustes. | Captura la confirmación y el número de puntos antes del bloqueo. La confirmación acredita la suscripción, aún falta contrastar el GPX. |
| Cámara | Agrega una parada, escribe una nota, deniega la cámara, habilítala en Ajustes, cancela una captura y toma otra. Guarda. | La nota se mantiene, la foto queda en la parada y sigue visible al reabrir la actividad. |
| Pantalla bloqueada | Camina al aire libre sin pausar durante la ventana de prueba indicada abajo. | Contrasta el aumento de puntos, el mapa y el GPX. Repite en ruta guiada y grabación libre. |
| Final de actividad | Fuera del intervalo anterior, pausa, desplázate, reanuda y camina hasta obtener más puntos. Finaliza y exporta el GPX mediante **Guardar en Archivos**. Recupera la conexión. | El indicador de uso del GPS cesa, el GPX tiene dos tramos y el resumen confirma la sincronización. |

El cierre forzado es otra prueba. iOS puede dejar de entregar posiciones al cerrar la app. Haz este ensayo por separado y verifica al volver que se conservaron las muestras anteriores.

## Contrastar el GPX desde el Mac

Con el reloj del iPhone y el Mac sincronizados, inicia la grabación, espera una posición válida y ejecuta en el Mac el comando siguiente. Bloquea el iPhone durante la cuenta inicial de diez segundos. Camina diez minutos, sin detenerte ni desbloquearlo hasta terminar el intervalo.

```bash
python3 scripts/qa/ios_gps.py prueba-campo --iphone --seconds 600
```

Guarda el archivo GPX exportado en el Mac, en la misma carpeta del proyecto, con el nombre `recorrido.gpx`. Ejecuta la comparación.

```bash
python3 scripts/qa/ios_gps.py prueba-campo --gpx recorrido.gpx
```

El guion informa el total de puntos, las muestras dentro del intervalo UTC, el mayor hueco y los tramos. Como criterio de este ensayo con movimiento exige tres posiciones distintas, tiempos crecientes y ningún hueco mayor que la mitad del ensayo o dos minutos, lo que sea menor. Una concentración de puntos al desbloquear no basta. El operador confirma el bloqueo, el estado de la red y la señal. Conserva la carpeta de evidencia y usa otra para cada repetición.

### Variante con iPhone Simulator

Con un solo simulador abierto y Trekkin instalada, selecciona una ubicación inicial próxima a Obrajes. Usa un simulador de prueba sin otra ruta simulada en curso.

```bash
xcrun simctl location booted set -16.518784,-68.114406
```

Inicia una grabación libre y concede la ubicación precisa y permanente. Tras obtener el primer punto, ejecuta el siguiente comando y usa **Device → Lock Screen** en los diez segundos iniciales. El guion inyecta ubicaciones con `simctl` cada cinco segundos y desactiva la simulación al terminar. Si usaste un identificador propio, añade `--bundle tu.identificador`.

```bash
python3 scripts/qa/ios_gps.py prueba-simulador --simulator --seconds 60
```

Desbloquea, finaliza y guarda el GPX. Puedes localizar los archivos del simulador desde el Mac con `xcrun simctl get_app_container booted com.walter202.trekkingapp data`. Compara el archivo con `python3 scripts/qa/ios_gps.py prueba-simulador --gpx recorrido.gpx`. El guion exige además coincidencias de hora y ubicación con dos puntos interiores inyectados. El simulador no reproduce la cámara, la batería, la recepción de satélites ni las condiciones de radio del dispositivo físico.

## Alternativa web en Safari

Desde la dirección HTTPS de la app, abre **Compartir → Agregar a pantalla de inicio**. Inicia sesión y descarga la ruta dentro de esa aplicación web antes de salir. Si conservas una descarga antigua y aparece «Sin mapa base» sin internet, vuelve a descargar la ruta con conexión para guardarla en el formato nuevo. El almacenamiento web depende del espacio libre y de las políticas del navegador.

### Prueba automatizada con WebKit

En la raíz del proyecto con las dependencias instaladas puedes verificar el inicio de la app web en un navegador con dimensiones de iPhone 14. Se usa un perfil temporal y un servidor local. El guion comprueba el icono y el manifiesto, apaga su servidor, reinicia el navegador y verifica que aparezca el menú con el service worker activo.

```bash
npm run export:web
python3 -m pip install playwright
python3 -m playwright install webkit
python3 scripts/qa/ios_webkit.py --dist dist --out prueba-webkit
```

Para la descarga y el GPS simulado prepara primero la exportación conectada a los emuladores locales, la ruta Obrajes y la cuenta de pruebas que describe [la guía de pruebas](../scripts/qa/README.md). Con `TREKKIN_TEST_EMAIL` y `TREKKIN_TEST_PASSWORD` definidos, ejecuta estos comandos con la carpeta de esa exportación. El primero guarda una actividad de prueba en los emuladores. El segundo comprueba el mapa alternativo y el zoom sin WebGL.

```bash
python3 scripts/qa/ios_webkit.py --dist dist-pruebas --out prueba-recorrido --field
python3 scripts/qa/ios_webkit.py --dist dist-pruebas --out prueba-vectorial --field --without-webgl
```

Las capturas corresponden a WebKit con perfil móvil. El ensayo web no mide la ejecución en segundo plano de la app nativa.
