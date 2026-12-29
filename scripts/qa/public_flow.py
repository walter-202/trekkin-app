"""Recorrido público de Trekkin con un contexto de navegador nuevo y sin sesión."""

import argparse
import re
import unicodedata
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import Locator, Page, expect, sync_playwright

OPEN_ROUTE = "Ver detalle de "
ADVANCED = "Mostrar u ocultar filtros avanzados de distancia y duración"


def button(page: Page, label: str) -> Locator:
    return page.get_by_role("button", name=label, exact=True)


def check_targets(controls: Locator) -> None:
    """Los controles pueden requerir desplazamiento vertical, nunca lateral."""
    failures = controls.evaluate_all("""elements => elements.flatMap(element => {
      const {width, height, left, right} = element.getBoundingClientRect();
      if (width >= 44 && height >= 44 && left >= -0.5 && right <= innerWidth + 0.5)
        return [];
      return [{label: element.ariaLabel || element.innerText, width, height, left, right}];
    })""")
    if failures:
        raise AssertionError(f"Controles pequeños o fuera de pantalla: {failures}")


def filter_choices(card: Locator) -> list[tuple[str, str, str]]:
    """Deriva cada opción y una alternativa incompatible de la ficha pública."""
    lines = card.inner_text().splitlines()
    level = next(line for line in lines if line in ("Fácil", "Moderado", "Difícil", "Experto"))
    km = float(next(line for line in lines if line.endswith(" km")).split()[0])
    duration = next(line for line in lines if re.fullmatch(r"\d+ (h( \d+ min)?|min)", line))
    minutes = sum(int(n) * (60 if unit == "h" else 1)
                  for n, unit in re.findall(r"(\d+) (h|min)", duration))
    return [
        ("Filtrar por", level, "Experto" if level == "Fácil" else "Fácil"),
        ("Filtrar distancia", "< 10 km" if km < 10 else "10–25 km" if km <= 25 else "> 25 km",
         "> 25 km" if km < 10 else "< 10 km"),
        ("Filtrar duración", "≤ 2 h" if minutes <= 120 else "2–6 h" if minutes <= 360 else "> 6 h",
         "> 6 h" if minutes <= 120 else "≤ 2 h"),
    ]


def run(page: Page, url: str, output: Path | None) -> None:
    def capture(name: str) -> None:
        if output:
            page.screenshot(path=output / f"{name}.png", animations="disabled")

    page.goto(url, wait_until="domcontentloaded", timeout=60_000)
    cards = page.get_by_role("button", name=re.compile("^" + OPEN_ROUTE))
    expect(cards.first, "El catálogo requiere una ruta pública").to_be_visible(timeout=30_000)
    check_targets(page.get_by_role("button"))
    capture("01-catalogo")
    title = cards.first.get_attribute("aria-label").removeprefix(OPEN_ROUTE)
    route = button(page, OPEN_ROUTE + title).first
    choices = filter_choices(route)
    search = page.get_by_label("Buscar rutas", exact=True)
    query = "".join(c for c in unicodedata.normalize("NFD", title.lower())
                    if not unicodedata.combining(c))[:100]
    search.fill(query)
    expect(route).to_be_visible()
    button(page, ADVANCED).click()
    for prefix, match, mismatch in choices:
        button(page, f"{prefix} {mismatch}").click()
        expect(route, f"{prefix}: excluir").to_have_count(0)
        button(page, f"{prefix} {match}").click()
        expect(route, f"{prefix}: incluir").to_be_visible()
    expect(button(page, ADVANCED)).to_contain_text("Filtros (2)")
    capture("02-filtros")
    print("OK · búsqueda y filtros combinados")

    route.click()
    heading = page.get_by_role("heading", name=title, exact=True)
    expect(heading).to_be_visible()
    button(page, "Compartir ruta").click()
    dialog = page.get_by_role("dialog")
    expect(dialog.get_by_text("Inicia sesión para compartir esta ruta.")).to_be_visible()
    capture("03-acceso")
    button(page, "Crear una cuenta nueva").click()
    guest = page.get_by_role("link", name="Explorar como invitado sin crear cuenta")
    expect(page.get_by_role("link", name="Ir a iniciar sesión")).to_be_visible()
    guest.click()
    expect(dialog).to_have_count(0)
    expect(heading).to_be_visible()
    button(page, "Volver al catálogo").click()
    expect(search).to_have_value(query)
    expect(route).to_be_visible()
    expect(button(page, ADVANCED)).to_contain_text("Filtros (2)")
    print("OK · detalle, acceso, registro y retorno como visitante con filtros")

    search.fill(uuid4().hex)
    expect(page.get_by_text("Sin coincidencias", exact=True)).to_be_visible()
    expect(cards).to_have_count(0)
    capture("04-vacio")
    button(page, "Ver todas las rutas").click()
    expect(search).to_have_value("")
    expect(button(page, "Limpiar filtros de búsqueda")).to_have_count(0)
    expect(route).to_be_visible()
    print("OK · recuperación de búsqueda sin resultados")

    # La barra no debe desaparecer con la barra de direcciones de Safari visible.
    page.set_viewport_size({"width": 320, "height": 568})
    tabs = page.get_by_role("tablist", name="Secciones principales")
    expect(tabs.get_by_role("tab")).to_have_count(5)
    check_targets(tabs.get_by_role("tab"))
    for name, hint in (("Planificar", "planificar una ruta"),
                       ("Grabar", "grabar un recorrido"),
                       ("Historial", "consultar tus recorridos")):
        tab = tabs.get_by_role("tab", name=name, exact=True)
        tab.press("Enter")
        expect(dialog.get_by_text(hint, exact=False)).to_be_visible()
        for label in ("Correo Electrónico", "Contraseña"):
            expect(dialog.get_by_label(label, exact=True)).to_have_css("font-size", "16px")
        dialog.get_by_role("button", name="Volver", exact=True).press("Enter")
        expect(dialog).to_have_count(0)
        expect(tab).to_be_focused()
    print("OK · acceso contextual y retorno a las tres pestañas protegidas")

    button(page, ADVANCED).click()
    expect(button(page, "Filtrar duración > 6 h")).to_be_visible()
    check_targets(page.get_by_role("button"))
    capture("05-filtros-320")
    button(page, "Abrir menú de navegación").click()
    expect(dialog.get_by_label("Cerrar menú")).to_be_visible()
    # WebKit monta el diálogo antes de que termine de deslizarse.
    dialog.get_by_label("Ir al catálogo de rutas", exact=True).click(trial=True)
    check_targets(dialog.get_by_role("button"))
    expect(dialog.get_by_label("Gestión de usuarios y roles")).to_have_count(0)
    capture("06-menu-320")
    dialog.get_by_label("Ver rutas descargadas offline").click()
    expect(dialog).to_have_count(0)
    button(page, "Volver al inicio").click()
    expect(cards.first).to_be_visible()
    page.set_viewport_size({"width": 1280, "height": 840})
    # Al cruzar el umbral de columnas se vuelve a montar la lista.
    expect(tabs.get_by_role("tab", name="Explorar")).to_be_visible()
    expect(cards.first).to_be_visible()
    check_targets(page.get_by_role("button"))
    if cards.count() > 1:
        first, second = (cards.nth(i).bounding_box() for i in range(2))
        if second["x"] <= first["x"] or abs(second["y"] - first["y"]) > 1:
            raise AssertionError("El catálogo de escritorio debe tener dos columnas")
    capture("07-escritorio")
    print("OK · menú, descargas y controles a 320, 390 y 1280 px")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:8094/")
    parser.add_argument("--chromium", help="Ruta al ejecutable local de Chromium")
    parser.add_argument("--screenshots", type=Path, help="Directorio opcional de evidencias")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chromium)
        try:
            page = browser.new_page(
                viewport={"width": 390, "height": 844}, locale="es-BO", reduced_motion="reduce"
            )
            page.set_default_timeout(10_000)
            run(page, args.url, args.screenshots)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
