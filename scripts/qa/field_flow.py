"""Check the Obrajes demo on a local static web export with Firebase emulators."""
import argparse
from os import environ
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from xml.etree import ElementTree

from playwright.sync_api import expect, sync_playwright

ROUTE = "Conexión UNANDES — UCB Obrajes"


def position(i: int) -> dict:
    return {"latitude": -16.518784 - i * .00013, "longitude": -68.114406 + i * .0001, "accuracy": 4}


def run(port: int, executable: str | None, output: Path) -> None:
    origin = f"http://localhost:{port}"
    output.mkdir(parents=True, exist_ok=True)
    email = environ["TREKKIN_TEST_EMAIL"]
    password = environ["TREKKIN_TEST_PASSWORD"]
    if not email.endswith("@example.test"):
        raise ValueError("Usa una cuenta ficticia @example.test del emulador.")

    with TemporaryDirectory() as profile, sync_playwright() as pw:
        held = []
        hold_detail = False

        def route_local(route):
            url = urlsplit(route.request.url)
            if url.hostname not in {"localhost", "127.0.0.1"}:
                route.abort()
            elif hold_detail and url.path.endswith("/google.firestore.v1.Firestore/Listen/channel"):
                held.append(route)
            else:
                route.continue_()

        def launch(offline: bool):
            ctx = pw.chromium.launch_persistent_context(
                profile, headless=True, executable_path=executable, offline=offline,
                args=["--enable-unsafe-swiftshader"], locale="es-BO",
                viewport={"width": 390, "height": 844}, device_scale_factor=2,
            )
            ctx.route("**/*", route_local)
            ctx.grant_permissions(["geolocation"], origin=origin)
            ctx.set_geolocation(position(0))
            return ctx

        def label(name: str):
            return page.get_by_label(name, exact=True).first

        def message(text: str):
            return page.get_by_text(text, exact=True).first

        def capture(step: str):
            page.screenshot(path=output / (step + ".png"), animations="disabled")

        ctx = launch(False)
        try:
            page = ctx.new_page()
            page.goto(origin, wait_until="domcontentloaded")
            page.wait_for_function("navigator.serviceWorker.controller?.state === 'activated'")
            label("Iniciar sesión o registrarse").click()
            label("Correo Electrónico").fill(email)
            label("Contraseña").fill(password)
            message("INICIAR SESIÓN").click()
            expect(label("Ver mi perfil")).to_be_visible(timeout=20000)
            label("Ver detalle de " + ROUTE).wait_for()
            # Hold only the local Firestore detail request. The catalog is deliberately
            # missing checkpoints, even though it contains valid links to both artifacts.
            hold_detail = True
            with page.expect_request(lambda req: "/google.firestore.v1.Firestore/Listen/channel" in req.url):
                label("Ver detalle de " + ROUTE).click()
            try:
                expect(page.get_by_role("heading", name=ROUTE, exact=True)).to_be_visible()
                expect(message("Cargando ruta…")).to_be_visible()
                expect(label("Descargar ruta para uso offline")).to_have_count(0)
                expect(message("No hay puntos registrados para esta ruta.")).to_have_count(0)
            finally:
                hold_detail = False
                for request in held:
                    request.continue_()
            expect(message("Puerta Principal UNANDES")).to_be_visible()
            label("Descargar ruta para uso offline").click()
            label("Confirmar descarga de la ruta").click()
            message("¡Ruta descargada!").wait_for()
            capture("01-descarga")
            ctx.close()

            ctx = launch(True)
            page = ctx.new_page()
            uploads = []
            page.on("response", lambda r: uploads.append(r) if
                    urlsplit(r.url).port == 9199 and r.request.method == "POST" else None)
            response = page.goto(origin, wait_until="domcontentloaded")
            assert response and response.from_service_worker
            assert not page.evaluate("navigator.onLine")
            label("Abrir menú de navegación").click()
            label("Ver rutas descargadas offline").click()
            label("Abrir " + ROUTE + " sin conexión").click()
            message("Mapa y recorrido disponibles sin internet.").wait_for()
            capture("02-mapa")
            # Exercise the downloaded map using real browser input while the network is off.
            canvas = page.locator("canvas.maplibregl-canvas").first
            expect(canvas).to_be_visible()
            box = canvas.bounding_box()
            assert box and box["width"] > 200 and box["height"] > 120
            page.wait_for_timeout(800)
            before = canvas.screenshot()
            canvas.dblclick()
            page.wait_for_timeout(1200)
            zoomed = canvas.screenshot()
            assert before != zoomed, "El zoom no cambió la vista sin red"
            capture("02c-zoom")
            box = canvas.bounding_box()
            x = box["x"] + box["width"] / 2
            y = box["y"] + box["height"] / 2
            page.mouse.move(x, y)
            page.mouse.down()
            try:
                page.mouse.move(x + 70, y - 40, steps=18)
            finally:
                page.mouse.up()
            page.wait_for_timeout(1200)
            assert zoomed != canvas.screenshot(), "El arrastre no cambió el mapa local"
            assert not page.evaluate("navigator.onLine")
            message("Mapa y recorrido disponibles sin internet.").wait_for()
            capture("02d-arrastre")
            page.get_by_text("Mapa vectorial y recorrido GPX", exact=True).first.scroll_into_view_if_needed()
            expect(page.get_by_label("Punto ", exact=False)).to_have_count(3)
            expect(message("Puerta Principal UNANDES")).to_be_visible()
            capture("02b-itinerario")
            label("Iniciar recorrido sin conexión").click()
            label("Iniciar actividad").click()
            label("Finalizar actividad").wait_for()
            # The browser must deliver distinct GPS timestamps to the normal watch.
            page.wait_for_timeout(2500)
            for i in range(1, 7):
                ctx.set_geolocation(position(i))
                page.wait_for_timeout(1500)
            capture("03-gps")
            label("Centrar en mi ubicación").click()
            label("Ver recorrido completo").wait_for()
            page.wait_for_timeout(450)
            focused = canvas.screenshot()
            capture("03a-ubicacion")
            label("Ver recorrido completo").click()
            label("Centrar en mi ubicación").wait_for()
            page.wait_for_timeout(700)
            assert focused != canvas.screenshot(), "No se recuperó la vista del recorrido"
            assert not page.evaluate("navigator.onLine")
            # Cross the threshold, then return to the first known point, still offline.
            ctx.set_geolocation({**position(0), "latitude": position(0)["latitude"] + .0013})
            warning = page.get_by_text("del trazado. Comprueba tu ubicación.", exact=False)
            expect(warning).to_be_visible(timeout=9000)
            warning.scroll_into_view_if_needed()
            capture("03b-desvio")
            page.wait_for_timeout(1800)
            ctx.set_geolocation(position(0))
            expect(warning).to_have_count(0, timeout=9000)
            assert not page.evaluate("navigator.onLine")
            label("Finalizar actividad").click()
            page.get_by_text("FINALIZAR", exact=True).last.click()
            label("Exportar recorrido GPX").wait_for()
            assert not page.evaluate("navigator.onLine")
            assert not uploads
            message("Cargando mapa…").wait_for(state="hidden")
            expect(message("Sin mapa base")).to_have_count(0)
            page.wait_for_timeout(600)
            capture("04-pendiente")
            with page.expect_download() as download:
                label("Exportar recorrido GPX").click()
            local = download.value.path().read_bytes()
            points = ElementTree.fromstring(local).findall(".//{*}trkpt")
            assert len(points) >= 5
            (output / "local.gpx").write_bytes(local)
            ctx.set_offline(False)
            message("Recorrido guardado y sincronizado en la nube").wait_for(timeout=45000)
            assert len(uploads) == 1 and uploads[0].ok
            message("Recorrido guardado y sincronizado en la nube").scroll_into_view_if_needed()
            capture("05-sincronizado")
            message("Volver al inicio").click()
            label("Abrir menú de navegación").click()
            label("Seguimiento GPS y realizar ruta").click()
            message("Elige una ruta para realizar").wait_for()
            label("Ver detalle de " + ROUTE).wait_for()
            capture("06-otra-ruta")
            label("Abrir menú de navegación").click()
            label("Ver historial de actividades").click()
            label("Actividad " + ROUTE).click()
            label("Repetir ruta").wait_for()
            ctx.set_offline(True)
            label("Repetir ruta").click()
            message("Preparar recorrido").wait_for()
            message("Paquete offline listo · Mapa vectorial y GPX descargados").wait_for()
            assert not page.evaluate("navigator.onLine")
            expect(label("Pausar actividad")).to_have_count(0)
            capture("07-repetir-descargada")
            print(f"OK · inicio sin red, {len(points)} posiciones y una subida a Storage local")
        finally:
            ctx.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8140)
    parser.add_argument("--chromium")
    parser.add_argument("--screenshots", type=Path, required=True)
    args = parser.parse_args()
    run(args.port, args.chromium, args.screenshots)
