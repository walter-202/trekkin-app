"""Comprueba un enlace en una copia local estática, sin reglas de reescritura."""
import argparse
from os import environ
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from field_flow import ROUTE


def run(port: int, chromium: str | None):
    origin = f"http://localhost:{port}"
    email = environ["TREKKIN_TEST_EMAIL"]
    if not email.endswith("@example.test"):
        raise ValueError("Usa una cuenta ficticia @example.test del emulador.")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chromium, args=["--enable-unsafe-swiftshader"])

        def fresh():
            context = browser.new_context(locale="es-BO", viewport={"width": 390, "height": 844},
                                          reduced_motion="reduce", service_workers="block")
            context.route("**/*", lambda r: r.continue_() if urlsplit(r.request.url).hostname
                          in {"localhost", "127.0.0.1"} else r.abort())
            context.grant_permissions(["clipboard-read", "clipboard-write"], origin=origin)
            return context.new_page()

        def click(name):
            page.get_by_label(name, exact=True).first.click()

        def login():
            page.get_by_label("Correo Electrónico", exact=True).fill(email)
            page.get_by_label("Contraseña", exact=True).fill(environ["TREKKIN_TEST_PASSWORD"])
            page.get_by_text("INICIAR SESIÓN", exact=True).click()
            expect(page.get_by_label("Ver mi perfil")).to_be_visible(timeout=15000)

        try:
            page = fresh()
            page.goto(origin, wait_until="domcontentloaded")
            click("Iniciar sesión o registrarse")
            login()
            detail = "Ver detalle de " + ROUTE
            click(detail)
            click("Compartir ruta")
            click("Copiar enlace de la ruta")
            page.get_by_text("Enlace copiado", exact=True).wait_for()
            link = page.evaluate("navigator.clipboard.readText()")
            assert link.startswith(origin + "/#/r/")
            page.context.close()

            page = fresh()
            response = page.goto(link, wait_until="domcontentloaded")
            assert response and response.ok
            expect(page.get_by_text(ROUTE, exact=True).first).to_be_visible()
            click("Compartir ruta")
            login()
            page.get_by_label("Copiar enlace de la ruta", exact=True).wait_for()
            click("Cerrar menú de compartir")
            click("Volver al catálogo")
            page.get_by_label(detail, exact=True).wait_for()
            expect(page).to_have_url(origin + "/")
            page.reload(wait_until="domcontentloaded")
            page.get_by_label(detail, exact=True).wait_for()
            page.goto(link)
            page.get_by_label("Volver al catálogo", exact=True).wait_for()
            page.go_back()
            page.get_by_label(detail, exact=True).wait_for()
            print("OK · enlace compartido, acceso, regreso, recarga y retroceso")
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8140)
    parser.add_argument("--chromium")
    args = parser.parse_args()
    run(args.port, args.chromium)
