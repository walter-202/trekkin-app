"""Run the field tools against the local demo Firebase emulators only."""
import argparse
import os
import time
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


def run(args):
    url = f"http://localhost:{args.port}/"
    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    name = f"Abra del Sol {int(time.time()) % 10000}"
    with sync_playwright() as pw:
        b = (pw.webkit.launch(executable_path=pw.webkit.executable_path) if args.webkit else
             pw.chromium.launch(executable_path=args.chromium, args=["--enable-unsafe-swiftshader"]))
        errors = []

        def new_page(admin=False):
            user = os.environ["TREKKIN_ADMIN_EMAIL" if admin else "TREKKIN_TEST_EMAIL"]
            if not user.endswith("@example.test"):
                raise ValueError("Solo se admiten cuentas ficticias.")
            ctx = b.new_context(locale="es-BO", viewport={"width": args.width, "height": 844 if args.width > 320 else 640},
                                reduced_motion="reduce", service_workers="block")
            ctx.route("**/*", lambda r: r.continue_() if urlparse(r.request.url).hostname in
                      {"localhost", "127.0.0.1"} else r.abort())
            page = ctx.new_page()
            page.set_default_timeout(22000)
            page.on("pageerror", lambda error: errors.append(str(error)[:120]))
            page.goto(url, wait_until="domcontentloaded")
            click(page, "Iniciar sesión o registrarse")
            label(page, "Correo Electrónico").fill(user)
            label(page, "Contraseña").fill(os.environ["TREKKIN_ADMIN_PASSWORD" if admin else "TREKKIN_TEST_PASSWORD"])
            click(page, "INICIAR SESIÓN")
            label(page, "Ver mi perfil").wait_for()
            return page

        def label(page, name):
            return page.get_by_label(name, exact=True).first

        def click(page, name):
            label(page, name).click()

        def snap(page, title):
            page.wait_for_timeout(350)
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            page.screenshot(path=out / (title + ".png"))
            print(title, flush=True)

        def navigate(page, name):
            click(page, "Abrir menú de navegación")
            click(page, name)

        def draft(page):
            navigate(page, "Planificar nueva ruta")

        def rename(page, title):
            label(page, "Nombre provisional de la ruta").fill(title)
            click(page, "GUARDAR CAMBIOS")

        try:
            p = new_page()
            click(p, "Comparar rutas")
            p.get_by_role("checkbox").nth(0).click()
            p.get_by_role("checkbox").nth(1).click()
            label(p, "Ver A").wait_for()
            snap(p, "01-comparar")
            click(p, "Ver A")
            click(p, "Equipo recomendado")
            click(p, "Nieve")
            click(p, "Pasaré la noche")
            click(p, "Agua y comida")
            label(p, "Equipo recomendado").scroll_into_view_if_needed()
            snap(p, "02-equipo")
            click(p, "Volver al catálogo")
            p.locator('[aria-label^="Ver detalle de "]').first.click()
            click(p, "Equipo recomendado")
            expect(label(p, "Agua y comida")).to_be_checked()
            click(p, "Reportar información incorrecta")
            click(p, "Acceso")
            click(p, "Enviar reporte")
            p.get_by_text("Describe el problema con al menos 6 caracteres.").wait_for()
            note = "El puente del acceso norte está cerrado. Referencia de prueba · " + name
            label(p, "Describe el problema").fill(note)
            snap(p, "03-reporte")
            click(p, "Enviar reporte")
            p.get_by_text("Reporte enviado al equipo de Trekkin.").wait_for()
            admin = new_page(True)
            navigate(admin, "Gestión de usuarios y roles")
            click(admin, "Reportes de rutas")
            admin.get_by_text(note, exact=True).wait_for()
            snap(admin, "04-bandeja")
            item = admin.get_by_text(note, exact=True).locator("..")
            item.get_by_label("Marcar revisado", exact=True).click()
            click(admin, "Confirmar cierre")
            expect(admin.get_by_text(note, exact=True)).to_have_count(0, timeout=16000)
            admin.context.close()
            draft(p)
            click(p, "Crear nueva ruta")
            label(p, "Nombre provisional de la ruta").fill(name)
            # External tiles are blocked. The empty planner must offer recovery and file import.
            expect(p.get_by_role("tab", name="Inicio", exact=True)).to_have_attribute("aria-selected", "true")
            retry = label(p, "Reintentar cargar el mapa")
            retry.wait_for()
            snap(p, "00-sin-mapa")
            retry.click()
            expect(label(p, "Nombre provisional de la ruta")).to_have_value(name)
            heights = [3420, 3432, 3450, 3458, 3457, 3442, 3453, 3468, 3480, 3471]
            points = "".join(
                f'<trkpt lat="{-16.518 + i * .002:.4f}" lon="-68.114"><ele>{h}</ele></trkpt>'
                for i, h in enumerate(heights)
            )
            with p.expect_file_chooser() as chooser:
                click(p, "Importar GPX, KML o CSV")
            chooser.value.set_files({
                "name": "sendero.gpx", "mimeType": "application/gpx+xml",
                "buffer": f'<gpx version="1.1"><trk><trkseg>{points}</trkseg></trk></gpx>'.encode()
            })
            profile = "3420 – 3480 m de altitud"
            p.get_by_text(profile, exact=True).wait_for()
            p.get_by_text(profile, exact=True).evaluate("el => el.scrollIntoView({block: 'center'})")
            snap(p, "07-elevacion")
            click(p, "Terreno, clima y notas")
            click(p, "Terreno · Sendero")
            click(p, "Clima previsto · Viento")
            label(p, "Notas del recorrido").fill("Cruce antes del mirador")
            label(p, "Terreno, clima y notas").evaluate("el => el.scrollIntoView({block:'start'})")
            snap(p, "07b-condiciones")
            click(p, "GUARDAR BORRADOR")
            label(p, "GUARDAR CAMBIOS").wait_for()
            expect(p.get_by_role("radio", checked=True)).to_have_count(1)
            other = new_page()
            draft(other)
            click(other, "Abrir borrador " + name)
            other.get_by_text(profile, exact=True).wait_for()
            click(other, "Terreno, clima y notas")
            expect(label(other, "Terreno · Sendero")).to_have_attribute("aria-selected", "true")
            expect(label(other, "Clima previsto · Viento")).to_have_attribute("aria-selected", "true")
            expect(label(other, "Notas del recorrido")).to_have_value("Cruce antes del mirador")
            click(other, "Clima previsto · Lluvia")
            click(other, "Terreno, clima y notas")
            rename(other, name + " nube")
            other.get_by_text("Cambios guardados.",exact=True).wait_for()
            click(other, "Volver")
            label(other, "Abrir borrador " + name + " nube").wait_for()
            rename(p, name + " local")
            label(p, "Guardar mi versión como copia").wait_for()
            snap(p, "05-conflicto")
            click(p, "Guardar mi versión como copia")
            expect(label(p, "Nombre provisional de la ruta")).to_have_value(name + " local (copia)")
            expect(label(p, "GUARDAR CAMBIOS")).to_be_enabled()
            click(p, "Volver")
            label(p, "Abrir borrador " + name + " local (copia)").wait_for()
            label(p, "Abrir borrador " + name + " nube").wait_for()
            snap(p, "06-copias")
            for page in (p, other):
                click(page, "Abrir borrador " + name + " nube")
            rename(other, name + " final")
            other.get_by_text("Cambios guardados.",exact=True).wait_for()
            click(other, "Volver")
            label(other, "Abrir borrador " + name + " final").wait_for()
            rename(p, name + " temporal")
            click(p, "Usar versión de la nube")
            click(p, "Descartar cambios locales")
            expect(label(p, "Nombre provisional de la ruta")).to_have_value(name + " final")
            if args.record:
                p.context.grant_permissions(["geolocation"])
                def position(i):
                    return {"latitude": -16.518 + i * .00015, "longitude": -68.114, "accuracy": 4}

                p.context.set_geolocation(position(0))
                click(p, "CONTINUAR: CONFIRMAR PUNTO DE INICIO")
                click(p, "CONFIRMAR PUNTO DE INICIO")
                click(p, "Iniciar ruta con GPS")
                label(p, "Pausar actividad").wait_for()
                p.wait_for_timeout(2200)
                for i in range(1, 6):
                    p.context.set_geolocation(position(i))
                    p.wait_for_timeout(1500)
                click(p, "Finalizar actividad")
                p.get_by_text("FINALIZAR", exact=True).last.click()
                p.get_by_text("Perfil de elevación", exact=True).wait_for()
                click(p, "Guardar trazado en mi ruta planificada")
                p.get_by_text("Sí, actualizar", exact=True).last.click()
                reviewed = p.get_by_text("RUTA ACTUALIZADA (EN REVISIÓN)", exact=True)
                reviewed.wait_for()
                reviewed.evaluate("el => el.scrollIntoView({block:'center'})")
                snap(p, "09-revision")
                expect(label(p, "Compartir ruta publicada")).to_have_count(0)
                # The independent session must see the submitted draft leave its editable list.
                other.reload()
                label(other, "Ver mi perfil").wait_for()
                draft(other)
                label(other, "Abrir borrador " + name + " local (copia)").wait_for()
                expect(label(other, "Abrir borrador " + name + " final")).to_have_count(0)
                p.get_by_text("Volver al inicio", exact=True).last.click()
            if args.history:
                navigate(p, "Ver historial de actividades")
                click(p, "7 días")
                p.get_by_text("DISTANCIA ACUMULADA", exact=True).wait_for()
                snap(p, "08-progreso")
                click(p, "30 días")
                click(p, "Todo")
            assert not errors, errors
            print("OK · equipo, reportes y dos resoluciones de cambios simultáneos")
        except Exception:
            for index, ctx in enumerate(b.contexts):
                for tab in ctx.pages:
                    tab.screenshot(path=out / f"error-{index}.png")
            raise
        finally:
            b.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--history", action="store_true", help="Requires a recent recorded activity.")
    parser.add_argument("--record", action="store_true", help="Record a synthetic GPS track in Chromium.")
    parser.add_argument("--width", type=int, default=390)
    parser.add_argument("--webkit", action="store_true")
    parser.add_argument("--chromium", default="/usr/bin/chromium")
    run(parser.parse_args())
