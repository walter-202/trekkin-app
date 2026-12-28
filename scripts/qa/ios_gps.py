"""HU-06 y HU-08. Contrasta los puntos del GPX de Trekkin con una ventana de prueba en UTC."""
import argparse
import json
import math
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from xml.etree import ElementTree as ET


def utc():
    return datetime.now(timezone.utc).isoformat()


def simctl(*args):
    return subprocess.check_output(["xcrun", "simctl", *args], text=True, timeout=30)


def choose_phone():
    devices = json.loads(simctl("list", "devices", "booted", "-j"))["devices"]
    phones = [item for group in devices.values() for item in group
              if item["state"] == "Booted" and "iPhone" in item["deviceTypeIdentifier"]]
    if len(phones) != 1:
        raise SystemExit("Inicia un solo simulador de iPhone.")
    return phones[0]["udid"]


def start(args):
    if not 30 <= args.seconds <= 3600:
        raise SystemExit("Elige un intervalo de 30 a 3600 segundos.")
    phone = choose_phone() if args.simulator else None
    if phone:
        simctl("get_app_container", phone, args.bundle, "app")
    args.folder.mkdir(parents=True, exist_ok=False)
    report = {"modo": "simulador" if phone else "iPhone", "fijaciones": []}
    print("Bloquea la pantalla ahora y mantenla bloqueada hasta el aviso final.", flush=True)
    time.sleep(10)
    report["inicio"] = utc()
    end = time.monotonic() + args.seconds
    if phone:
        # Walk at ~2.2 m/s. Keep the submitted position during the whole interval.
        try:
            while time.monotonic() < end:
                i = len(report["fijaciones"])
                lat, lon = round(-16.518784 - i * .00008, 6), round(-68.114406 + i * .00006, 6)
                simctl("location", phone, "set", f"{lat},{lon}")
                report["fijaciones"].append({"utc": utc(), "lat": lat, "lon": lon})
                time.sleep(max(0, min(5, end - time.monotonic())))
        finally:
            simctl("location", phone, "clear")
    else:
        time.sleep(args.seconds)
    report["fin"] = utc()
    (args.folder / "intervalo.json").write_text(json.dumps(report, indent=2) + "\n")
    print("Desbloquea, comprueba el trazado, finaliza y guarda el GPX para comparar.")


def when(value):
    if not value:
        raise SystemExit("Falta una hora de registro.")
    stamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if stamp.tzinfo is None:
        raise SystemExit("Se requiere hora con zona horaria.")
    return stamp.timestamp()


def compare(args):
    report = json.loads((args.folder / "intervalo.json").read_text())
    begin, end = when(report["inicio"]), when(report["fin"])
    if end - begin < 29:
        raise SystemExit("El intervalo es demasiado corto.")
    segments = ET.parse(args.gpx).findall(".//{*}trkseg")
    points = []
    for segment in segments:
        for point in segment.findall("{*}trkpt"):
            stamp = when(point.findtext("{*}time"))
            lat, lon = float(point.attrib["lat"]), float(point.attrib["lon"])
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                raise SystemExit("Coordenada fuera de rango.")
            if points and stamp <= points[-1][0]:
                raise SystemExit("El GPX contiene horas repetidas o fuera de orden.")
            points.append((stamp, lat, lon))
    rows = [(t, lat, lon) for t, lat, lon in points if begin < t < end]
    if len(rows) < 3 or len({(lat, lon) for t, lat, lon in rows}) < 3:
        raise SystemExit("Sin evidencia suficiente de movimiento en el intervalo.")
    times = [begin] + [p[0] for p in rows] + [end]
    gap = max(b - a for a, b in zip(times, times[1:]))
    summary = {
        "modo": report["modo"], "tramos": len(segments), "puntosTotales": len(points),
        "puntosEnIntervalo": len(rows), "intervaloSegundos": round(end - begin, 2),
        "mayorHuecoSegundos": round(gap, 2),
    }
    if report["modo"] == "simulador":
        hits = [fix for fix in report["fijaciones"][1:-1]
                if any(abs(t - when(fix["utc"])) < 6 and
                       math.hypot(lat - fix["lat"], lon - fix["lon"]) < .00003
                       for t, lat, lon in rows)]
        summary["posicionesInterioresCoincidentes"] = len(hits)
        if len(hits) < 2:
            raise SystemExit("El GPX no coincide en hora y posición con el trayecto del simulador.")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    if gap > min(120, (end - begin) / 2):
        raise SystemExit("Se detectó un hueco largo. Revisa la señal, las pausas y la hora.")
    print("Muestras verificadas. El bloqueo de la pantalla requiere confirmación del operador.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="Carpeta nueva para el ensayo o existente para comparar")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--simulator", action="store_true", help="Inyecta posiciones con simctl")
    mode.add_argument("--iphone", action="store_true", help="Registra la ventana horaria para caminar con un iPhone")
    mode.add_argument("--gpx", type=Path, help="Compara el GPX exportado con la ventana registrada")
    parser.add_argument("--seconds", type=int, default=60, help="Duración, sin contar 10 s para bloquear")
    parser.add_argument("--bundle", default="com.walter202.trekkingapp")
    opts = parser.parse_args()
    compare(opts) if opts.gpx else start(opts)
