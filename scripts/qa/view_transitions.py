"""Measure actual catalog transitions, including the browser's ready promise."""
import argparse
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

PROBE = """
(() => {
  window.steps = [];
  const start = document.startViewTransition;
  if (!start) return;
  const names = () => [...document.querySelectorAll('[data-testid^="vt-"]')]
    .filter(n => n.getClientRects().length)
    .map(n => getComputedStyle(n).viewTransitionName).sort();
  document.startViewTransition = function (callback) {
    const step = {before: names()};
    window.steps.push(step);
    const transition = start.call(this, callback);
    transition.ready.then(() => {
      step.after = names();
      step.ready = true;
      step.animations = document.getAnimations().length;
    }, e => step.error = e.name);
    transition.finished.then(() => step.finished = true, e => step.error = e.name);
    return transition;
  };
})();
"""


def run(browser, url, mode, output):
    p = browser.new_page(viewport={"width": 390, "height": 844}, locale="es-BO",
                         reduced_motion="reduce" if mode == "reduce" else "no-preference")
    p.set_default_timeout(30000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)[:160]))
    if mode == "fallback":
        p.add_init_script("Object.defineProperty(document,'startViewTransition',{value:undefined})")
    p.add_init_script(PROBE)
    p.goto(url, wait_until="domcontentloaded")
    enabled = p.evaluate("typeof document.startViewTransition === 'function'") and mode in {"motion", "compact"}
    cards = p.get_by_role('button', name=re.compile('^Ver detalle de '))
    cards.first.wait_for()
    if mode == "compact":
        p.get_by_label("Ver en lista compacta", exact=True).click()
        p.get_by_label("Ver con fotos", exact=True).wait_for()
    if mode == "switch":
        card = cards.first
        card.hover()
        p.wait_for_timeout(300)
        before = card.evaluate("el => getComputedStyle(el).transform")
        p.emulate_media(reduced_motion="reduce")
        p.wait_for_function("el => getComputedStyle(el).transitionDuration === '0s'",
                            arg=card.element_handle())
        after = card.evaluate("el => getComputedStyle(el).transform")
        assert before != after and after == "none", (before, after)
        p.mouse.move(0, 0)
    card = cards.last
    name = card.get_attribute("aria-label")
    card.scroll_into_view_if_needed()
    p.wait_for_timeout(450)
    start = card.bounding_box()["y"]
    card.focus()
    card.press("Enter")
    back = p.get_by_role("button", name="Volver al catálogo", exact=True)
    back.wait_for()
    if enabled:
        p.wait_for_function("steps[0]?.finished || steps[0]?.error")
    p.wait_for_timeout(300)
    forward_focus = back.evaluate("e => document.activeElement === e")
    back.press("Enter")
    target = p.get_by_role("button", name=name, exact=True)
    target.wait_for()
    if enabled:
        p.wait_for_function("steps[1]?.finished || steps[1]?.error")
    p.wait_for_timeout(360)
    y = target.bounding_box()["y"]
    log = dict(mode=mode, enabled=enabled, steps=p.evaluate("window.steps"),
               start=start, end=y, forwardFocus=forward_focus,
               returnFocus=target.evaluate("e => document.activeElement === e"),
               clean=p.evaluate("!document.documentElement.classList.contains('trekkin-vt')"),
               errors=errors)
    p.screenshot(path=output / (mode + "-return.png"))
    p.close()
    return log


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", required=True)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--webkit", action="store_true")
    parser.add_argument("--chromium", default="/usr/bin/chromium")
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.webkit.launch(executable_path=pw.webkit.executable_path) if args.webkit else pw.chromium.launch(
            executable_path=args.chromium, args=["--enable-unsafe-swiftshader"])
        results = []
        for mode in ("motion", "compact", "reduce", "switch", "fallback"):
            result = run(browser, args.url, mode, args.out)
            results.append(result)
            print(json.dumps(result), flush=True)
        browser.close()
    (args.out / "transitions.json").write_text(json.dumps(results, indent=2))
    for r in results:
        assert r["clean"] and not r["errors"], r
        assert len(r["steps"]) == (2 if r["enabled"] else 0), r
        for step in r["steps"]:
            assert step.get("finished") and step.get("ready") and step["animations"], step
            assert step["before"] == step["after"] == [
                "trekkin-app-header", "trekkin-route-badge",
                "trekkin-route-hero", "trekkin-route-title",
            ], step
        assert abs(r["start"] - r["end"]) < 4 and r["forwardFocus"] and r["returnFocus"], r
