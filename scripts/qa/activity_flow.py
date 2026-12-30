"""Regresión de navegación, reintento y recuperación GPX con emuladores locales."""
import argparse
import re
from os import environ
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree

from playwright.sync_api import Page, expect, sync_playwright

from field_flow import position


def run(port: int, chromium: str | None, out: Path):
    out.mkdir(exist_ok=True, parents=True)
    origin = f"http://localhost:{port}"
    email = environ["TREKKIN_TEST_EMAIL"]
    if not email.endswith("@example.test"):
        raise ValueError("Se necesita una cuenta ficticia @example.test del emulador.")

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chromium, args=["--enable-unsafe-swiftshader"])
        errors = []

        def enter() -> Page:
            context = browser.new_context(locale="es-BO", device_scale_factor=1.5, reduced_motion="reduce",
                                          viewport={"width": 390, "height": 844}, service_workers="block")
            context.route("**/*", lambda r: r.continue_() if urlsplit(r.request.url).hostname
                          in {"localhost", "127.0.0.1"} else r.abort())
            context.grant_permissions(["geolocation"], origin=origin)
            context.set_geolocation(position(0))
            tab = context.new_page()
            tab.on("pageerror", lambda error: errors.append(error.message))
            tab.goto(origin, wait_until="domcontentloaded")
            tab.get_by_label("Iniciar sesión o registrarse", exact=True).click()
            tab.get_by_label("Correo Electrónico", exact=True).fill(email)
            tab.get_by_label("Contraseña", exact=True).fill(environ["TREKKIN_TEST_PASSWORD"])
            tab.get_by_text("INICIAR SESIÓN", exact=True).click()
            tab.get_by_label("Ver mi perfil", exact=True).wait_for()
            return tab

        def save(name: str):
            page.mouse.move(0, 0)
            page.wait_for_timeout(450)
            page.screenshot(path=out / f"{name}.png", animations="disabled")

        def press(name: str):
            page.get_by_label(name, exact=True).first.click()

        def move(start: int, end: int):
            for i in range(start, end):
                page.context.set_geolocation(position(i))
                page.wait_for_timeout(1500)

        def export():
            with page.expect_download() as exported:
                press("Exportar recorrido GPX")
            return exported.value.path().read_bytes()

        def reject_upload(route):
            if route.request.method == "POST":
                route.fulfill(status=403, json={"error": {"code": 403, "message": "Prueba local"}},
                              headers={"access-control-allow-origin": "*"})
            else:
                route.fallback()

        try:
            page = enter()
            press("Grabar")
            page.get_by_label("Pausar actividad", exact=True).wait_for()
            page.wait_for_timeout(2000)
            move(1, 5)
            page.get_by_text("Ubicación registrada · Ver detalles", exact=True).click()
            for label in ("Lecturas GPS", "Última lectura ·", "Ritmo promedio", "Velocidad promedio", "Desnivel estimado"):
                expect(page.get_by_text(label, exact=False).first).to_be_visible()
            page.get_by_text("Sin mapa base", exact=True).wait_for()
            press("Reintentar cargar el mapa")
            page.get_by_text("Sin mapa base", exact=True).wait_for()
            expect(page.get_by_label("Esquema del recorrido sin mapa base")).to_be_visible()
            save("01-diagnostico")
            press("Abrir menú de navegación")
            press("Ver rutas descargadas offline")
            active = "Grabación en curso. Volver al recorrido"
            page.get_by_label(active, exact=True).wait_for()
            save("02-en-curso")
            press(active)
            press("Pausar actividad")
            press("Abrir menú de navegación")
            press("Ir al catálogo de rutas")
            paused = "Grabación en pausa. Volver al recorrido"
            page.get_by_label(paused, exact=True).wait_for()
            save("03-pausa")
            press(paused)
            page.set_viewport_size({"width": 320, "height": 568})
            page.get_by_label("Reanudar actividad", exact=True).wait_for()
            page.get_by_text("Sin mapa base", exact=True).wait_for()
            save("04-pausa-mini")
            page.get_by_text("GPS en pausa · Ver detalles", exact=True).click()
            paused_at = page.get_by_text(re.compile(r"^Pausa · \d")).first
            paused_at.scroll_into_view_if_needed()
            expect(paused_at).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            save("04b-pausa-diagnostico")
            press("Reanudar actividad")
            page.set_viewport_size({"width": 390, "height": 844})
            page.wait_for_timeout(1800)
            move(6, 10)
            expect(page.get_by_text("Reanudación · ", exact=False).first).to_be_visible()

            storage = "http://127.0.0.1:9199/**"
            page.route(storage, reject_upload)
            press("Finalizar actividad")
            page.get_by_text("FINALIZAR", exact=True).last.click()
            page.get_by_label("Reintentar sincronización", exact=True).wait_for()
            page.get_by_text("Sin mapa base", exact=True).wait_for()
            save("05-reintentar")
            page.unroute(storage, reject_upload)
            press("Reintentar sincronización")
            page.get_by_text("Recorrido guardado y sincronizado en la nube", exact=True).wait_for()
            save("06-sincronizado")
            local = export()
            data = ElementTree.fromstring(local)
            segments = data.findall(".//{*}trkseg")
            points = len(data.findall(".//{*}trkpt"))
            assert len(segments) == 2 and min(map(len, segments)) >= 2
            page.context.close()

            page = enter()
            reads = []
            page.on("response", lambda r: reads.append(r) if urlsplit(r.url).port == 9199
                    and "alt=media" in r.url and r.ok else None)
            press("Historial")
            page.locator('[aria-label^="Actividad Ruta grabada"]').first.click()
            page.get_by_text(f"GPX recuperado de la nube · {points} puntos", exact=True).wait_for()
            page.get_by_text("Sin mapa base", exact=True).wait_for()
            save("07-recuperado")
            assert len(reads) == 1 and reads[0].body() == local
            assert export() == local, "La reexportación del historial debe conservar el GPX"
            save("08-exportado")
            press("Volver al historial")
            expect(page.get_by_text("Mis actividades", exact=True)).to_be_visible()
            page.locator('[aria-label^="Actividad Ruta grabada"]').first.click()
            press("Repetir mi trazado")
            expect(page.get_by_text("Preparar recorrido", exact=True)).to_be_visible()
            expect(page.get_by_text("Guía personal basada", exact=False)).to_be_visible()
            expect(page.get_by_label("Pausar actividad", exact=True)).to_have_count(0)
            save("09-repetir-personal")
            assert not errors, errors
            print(f"OK · {points} puntos en dos tramos. GPX idéntico en ambos navegadores.")
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8140)
    parser.add_argument("--chromium")
    parser.add_argument("--screenshots", type=Path, required=True)
    args = parser.parse_args()
    run(args.port, args.chromium, args.screenshots)
