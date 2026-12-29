"""Comprueba los formularios de acceso al girar un iPhone simulado, sin crear cuentas."""

import argparse

from playwright.sync_api import Page, expect, sync_playwright


def rotate(page: Page, landscape: bool) -> None:
    width, height = (844, 390) if landscape else (390, 664)
    page.set_viewport_size({"width": width, "height": height})
    # Espera a que React Native cambie la distribución antes de consultar los campos.
    note = page.get_by_text("Rutas verificadas, seguimiento GPS y mapas de montaña en Bolivia.")
    if landscape:
        expect(note).to_be_visible()
    else:
        expect(note).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")


def run(page: Page, url: str) -> None:
    page.goto(url, wait_until="domcontentloaded")
    page.get_by_role("button", name="Iniciar sesión o registrarse").click()
    email = page.get_by_label("Correo Electrónico", exact=True)
    email.fill("senderista@example.test")
    for landscape in (True, False):
        rotate(page, landscape)
        expect(email).to_have_value("senderista@example.test")

    page.get_by_role("button", name="Crear una cuenta nueva").click()
    name = page.get_by_label("Nombre completo", exact=True)
    name.fill("Alba Flores")
    terms = page.get_by_role("checkbox", name="Aceptar términos y normas de seguridad en montaña")
    expect(terms).not_to_be_checked()
    terms.click()
    for landscape in (True, False):
        rotate(page, landscape)
        expect(name).to_have_value("Alba Flores")
        expect(terms).to_be_checked()

    # La validación local debe enfocar el alias, antes del correo en la pantalla.
    page.get_by_role("button", name="Crear cuenta", exact=True).click()
    alias = page.get_by_label("Alias de usuario", exact=True)
    expect(alias).to_be_focused()
    expect(alias).to_be_in_viewport(ratio=1)
    page.get_by_role("link", name="Explorar como invitado sin crear cuenta").click()
    expect(page.get_by_role("dialog")).to_have_count(0)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:3000/")
    parser.add_argument("--browser", choices=("webkit", "chromium"), default="webkit")
    parser.add_argument("--executable", help="Ruta al navegador instalado")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.browser).launch(executable_path=args.executable)
        try:
            device = {k: v for k, v in pw.devices["iPhone 14"].items() if k != "default_browser_type"}
            page = browser.new_page(**device, locale="es-BO")
            page.set_default_timeout(60_000)
            expect.set_options(timeout=15_000)
            run(page, args.url)
            print(f"OK · giro, campos, términos, validación y vuelta al catálogo en {args.browser}")
        finally:
            browser.close()


if __name__ == "__main__":
    main()
