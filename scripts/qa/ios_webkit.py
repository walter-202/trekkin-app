"""WebKit con perfil iPhone 14. El ensayo no inicia un simulador de iOS."""
import argparse
import json
import os
import socket
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urlsplit
from xml.etree import ElementTree

from playwright.sync_api import sync_playwright

ROUTE = "Conexión UNANDES — UCB Obrajes"


class LocalOnly(SimpleHTTPRequestHandler):
    def end_headers(self):
        # The test only serves the local Expo export and optionally the Firebase emulators.
        self.send_header("Content-Security-Policy",
                         "default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'" + self.server.allowed)
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


def capture(page, folder, name):
    page.screenshot(path=folder / (name + ".png"), animations="disabled")


def position(step):
    return {"latitude": -16.518784 - step * .00013,
            "longitude": -68.114406 + step * .0001, "accuracy": 4}


def field(context, page, origin, args):
    """Uses only a fresh test account on the local Firebase emulators."""
    email = os.environ["TREKKIN_TEST_EMAIL"]
    password = os.environ["TREKKIN_TEST_PASSWORD"]
    if not email.endswith("@example.test"):
        raise ValueError("Se requiere una cuenta ficticia del emulador.")
    context.grant_permissions(["geolocation"], origin=origin)
    context.set_geolocation(position(0))

    def label(name):
        return page.get_by_label(name, exact=True).first

    def text(name):
        return page.get_by_text(name, exact=True).first

    label("Iniciar sesión o registrarse").click()
    label("Correo Electrónico").fill(email)
    label("Contraseña").fill(password)
    text("INICIAR SESIÓN").click()
    label("Ver mi perfil").wait_for()
    label("Ver detalle de " + ROUTE).wait_for()
    capture(page, args.out, "01-catalogo")
    label("Ver detalle de " + ROUTE).click()
    label("Descargar ruta para uso offline").click()
    label("Confirmar descarga de la ruta").click()
    text("¡Ruta descargada!").wait_for()
    capture(page, args.out, "02-descarga")
    text("Listo").click()
    context.set_offline(True)
    page.wait_for_function("!navigator.onLine")
    label("Abrir menú de navegación").click()
    label("Ver rutas descargadas offline").click()
    label("Abrir " + ROUTE + " sin conexión").click()
    label("Iniciar recorrido sin conexión").wait_for()
    capture(page, args.out, "03-mapa")
    if args.without_webgl:
        label("Acercar mapa").click()
        page.get_by_text("Mapa local · 2×", exact=True).wait_for()
    else:
        text("Mapa y recorrido disponibles sin internet.").wait_for()
        page.get_by_label("Mapa de " + ROUTE).first.dblclick()
        page.wait_for_timeout(1200)
    capture(page, args.out, "04-zoom")
    if page.evaluate("navigator.onLine"):
        raise AssertionError("Se reconectó la red durante el zoom.")
    print("OK · descarga y zoom sin red")
    if args.without_webgl:
        return

    uploads = []
    page.on("response", lambda r: uploads.append(r) if
            urlsplit(r.url).port == 9199 and r.request.method == "POST" else None)
    label("Iniciar recorrido sin conexión").click()
    label("Iniciar actividad").click()
    label("Finalizar actividad").wait_for()
    page.wait_for_timeout(2500)
    for i in range(1, 7):
        context.set_geolocation(position(i))
        page.wait_for_timeout(1500)
    capture(page, args.out, "05-gps")
    label("Finalizar actividad").click()
    page.get_by_text("FINALIZAR", exact=True).last.click()
    label("Exportar recorrido GPX").wait_for()
    text("Cargando mapa…").wait_for(state="hidden")
    capture(page, args.out, "06-pendiente")
    with page.expect_download() as download:
        label("Exportar recorrido GPX").click()
    data = download.value.path().read_bytes()
    points = ElementTree.fromstring(data).findall(".//{*}trkpt")
    if len(points) < 5 or page.evaluate("navigator.onLine") or uploads:
        raise AssertionError("Revisa el GPX local o la conectividad.")
    (args.out / "local.gpx").write_bytes(data)
    context.set_offline(False)
    message = text("Recorrido guardado y sincronizado en la nube")
    message.wait_for(timeout=120000)
    if len(uploads) != 1 or not uploads[0].ok:
        raise AssertionError("Se esperaba una sola subida correcta al emulador.")
    message.scroll_into_view_if_needed()
    capture(page, args.out, "07-sincronizado")
    print(f"OK · {len(points)} posiciones simuladas, GPX local y una subida a Storage emulado")


def run(args):
    if not (args.dist / "trekkin-shell-sw.js").is_file():
        raise SystemExit("Se requiere la exportación web con service worker.")
    args.out.mkdir(parents=True, exist_ok=False)
    with TemporaryDirectory() as profile, sync_playwright() as pw:
        device = {k: v for k, v in pw.devices["iPhone 14"].items() if k != "default_browser_type"}

        def browser():
            return pw.webkit.launch_persistent_context(
                profile, headless=True, executable_path=pw.webkit.executable_path, locale="es-BO", **device)

        handler = partial(LocalOnly, directory=str(args.dist.resolve()))
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            server.allowed = (" http://127.0.0.1:8180 http://127.0.0.1:9199 http://127.0.0.1:9099"
                              if args.field else "")
            Thread(target=server.serve_forever, daemon=True).start()
            port = server.server_port
            origin = f"http://localhost:{port}"
            context = browser()
            try:
                page = context.new_page()
                page.set_default_timeout(90000)
                if args.without_webgl:
                    page.add_init_script("""
                      const orig = HTMLCanvasElement.prototype.getContext;
                      HTMLCanvasElement.prototype.getContext = function(type,...args) {
                        return type.includes('webgl') ? null : orig.call(this,type,...args);
                      };
                    """)
                page.goto(origin, wait_until="domcontentloaded")
                page.wait_for_function("navigator.serviceWorker.controller?.state === 'activated'")
                meta = page.evaluate("""async () => ({
                    userAgent: navigator.userAgent,
                    webgl2: !!document.createElement('canvas').getContext('webgl2'),
                    manifest: new URL(document.querySelector('link[rel=manifest]').href).pathname,
                    icon: new URL(document.querySelector('link[rel=apple-touch-icon]').href).pathname,
                    cache: (await (await caches.open((await caches.keys())[0])).keys())
                      .map(f=>new URL(f.url).pathname)
                })""")
                if not {meta["manifest"], meta["icon"], "/index.html"}.issubset(meta["cache"]):
                    raise AssertionError("Falta un recurso del inicio sin red.")
                (args.out / "webkit.json").write_text(json.dumps(meta, indent=2))
                if args.field:
                    if meta["webgl2"] == args.without_webgl:
                        raise AssertionError("La capacidad WebGL2 no coincide con la prueba.")
                    field(context, page, origin, args)
            finally:
                server.shutdown()
                context.close()
        if args.field:
            return
        # WebKit's emulated offline flag can block navigation before the service
        # worker even runs. Remove the actual HTTP server and restart the process.
        with socket.socket() as client:
            if client.connect_ex(("127.0.0.1", port)) == 0:
                raise AssertionError("El servidor local sigue accesible.")
        context = browser()
        try:
            page = context.new_page()
            page.goto(origin, wait_until="domcontentloaded")
            page.get_by_label("Abrir menú de navegación", exact=True).wait_for()
            page.wait_for_function("navigator.serviceWorker.controller?.state === 'activated'")
            capture(page, args.out, "reinicio")
            print("OK · proceso WebKit reiniciado, servidor apagado, manifest, icono y service worker")
        finally:
            context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", type=Path, required=True, help="Exportación web local")
    parser.add_argument("--out", type=Path, required=True, help="Carpeta nueva de evidencias")
    parser.add_argument("--field", action="store_true", help="Descarga y grabación con emuladores locales")
    parser.add_argument("--without-webgl", action="store_true", help="Verifica vista vectorial de respaldo")
    run(parser.parse_args())
