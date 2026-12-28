"""Prueba controlada en AVD propio. Requiere Trekkin visible y grabación activa."""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from xml.etree import ElementTree


SERVICES = ("LocationTaskService", "TrekkinGpsService")


def timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def capture(args):
    folder = args.out
    if not re.fullmatch(r"emulator-\d+", args.serial) or not re.fullmatch(r"[\w.]+", args.package):
        raise SystemExit("Indica un AVD local con --serial emulator-N y el paquete instalado")
    if args.seconds < 3 or not 4 <= args.count <= 60 or abs(args.lat) >= 89.9 or abs(args.lng) >= 179.9:
        raise SystemExit("Usa al menos 3 s, entre 4 y 60 posiciones y una coordenada inicial válida")
    folder.mkdir(parents=True, exist_ok=True)
    manifest = folder / "registro.json"
    if manifest.exists():
        raise SystemExit("El directorio ya contiene un registro. Elige otro destino.")
    events = []

    def adb(*argv, raw=False):
        output = subprocess.check_output([args.adb, "-s", args.serial, *argv], timeout=50)
        return output if raw else output.decode(errors="replace").strip()

    def log(**data):
        event = {"utc": timestamp(), **data}
        events.append(event)
        manifest.write_text(json.dumps(events, ensure_ascii=False, indent=2) + "\n")
        print(event, flush=True)

    def check_state(label, screenshot=False):
        dump = adb("shell", "dumpsys", "activity", "services", args.package)
        services = [part for part in re.split(r"(?m)^\s*\* ServiceRecord", dump)
                    if any(name in part for name in SERVICES)]
        active = any(re.search(r"\bisForeground=true\b", part) for part in services)
        power = adb("shell", "dumpsys", "power")
        wake = re.search(r"mWakefulness=(\w+)", power)
        awake = wake.group(1) if wake else "unknown"
        visible = False
        if screenshot:
            windows = adb("shell", "dumpsys", "window", "windows")
            visible = any("mCurrentFocus=" in line and args.package + "/" in line
                          for line in windows.splitlines())
            if not visible:
                windows = adb("shell", "dumpsys", "window")
                visible = any("mCurrentFocus=" in line and args.package + "/" in line
                              for line in windows.splitlines())
            if visible and awake == "Awake":
                png = adb("exec-out", "screencap", "-p", raw=True)
                if png.startswith(b"\x89PNG"):
                    (folder / (label + ".png")).write_bytes(png)
        log(state=label, power=awake, visible=visible if screenshot else None, foreground=active,
            service=[line.strip() for part in services for line in part.splitlines()
                     if any(name in line for name in SERVICES) or "isForeground=" in line][:5])
        return awake, visible, active

    if adb("shell", "getprop", "ro.kernel.qemu") != "1" and adb("shell", "getprop", "ro.boot.qemu") != "1":
        raise SystemExit("Este guion requiere un Android Virtual Device")
    grants = adb("shell", "dumpsys", "package", args.package)
    permissions = [name for name in ("ACCESS_FINE_LOCATION", "ACCESS_BACKGROUND_LOCATION")
                   if "android.permission." + name + ": granted=true" in grants]
    log(package=args.package, emulator=args.serial, permissions=permissions,
        airplane_mode=adb("shell", "settings", "get", "global", "airplane_mode_on"))
    if len(permissions) != 2:
        raise SystemExit("Activa primero la ubicación precisa y el acceso siempre en el AVD")
    if check_state("antes", True) != ("Awake", True, True):
        raise SystemExit("Verifica Trekkin visible y el servicio GPS activo antes de empezar")
    try:
        adb("shell", "input", "keyevent", "KEYCODE_SLEEP")
        time.sleep(2)
        for i in range(args.count):
            if i in (0, args.count // 2):
                wake, _, active = check_state("bloqueo-" + str(i))
                if wake not in {"Asleep", "Dozing"} or not active:
                    raise SystemExit("No se comprobó pantalla apagada y servicio activo")
            lat = round(args.lat - i * 0.00013, 6)
            lng = round(args.lng + i * 0.00010, 6)
            result = adb("emu", "geo", "fix", str(lng), str(lat), "3600", "10")
            if "KO" in result or "OK" not in result:
                raise SystemExit("El AVD no confirmó la inyección de ubicación")
            log(fix=i, lat=lat, lng=lng)
            time.sleep(args.seconds)
        wake, _, active = check_state("fin-bloqueo")
        if wake not in {"Asleep", "Dozing"} or not active:
            raise SystemExit("Se interrumpió el bloqueo o servicio durante el recorrido")
    finally:
        adb("shell", "input", "keyevent", "KEYCODE_WAKEUP")
        time.sleep(3)
        adb("shell", "wm", "dismiss-keyguard")
        check_state("despues", True)
    print("Inyección confirmada. Comprueba el archivo exportado con --gpx antes de concluir.")


def check_gpx(args):
    events = json.loads((args.out / "registro.json").read_text())
    fixes = [row for row in events if "fix" in row]
    end = next(row["utc"] for row in events if row.get("state") == "fin-bloqueo")
    start = next(row["utc"] for row in events if row.get("state") == "bloqueo-0")
    rows = []
    for point in ElementTree.parse(args.gpx).iterfind(".//{*}trkpt"):
        utc = point.findtext("{*}time")
        if not utc:
            continue
        instant = datetime.fromisoformat(utc.replace("Z", "+00:00"))
        if datetime.fromisoformat(start) <= instant < datetime.fromisoformat(end):
            rows.append((float(point.get("lat")), float(point.get("lon"))))
    hits = [r["fix"] for r in fixes[1:-1] if any(
        abs(lat - r["lat"]) < 0.000035 and abs(lng - r["lng"]) < 0.000035 for lat, lng in rows)]
    print(f"{len(rows)} puntos GPX en el intervalo de bloqueo, posiciones interiores confirmadas {hits}")
    if len(hits) < 2:
        raise SystemExit("Sin evidencia suficiente en el GPX. Revisa señal y hora UTC del AVD.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--serial", help="Identificador del AVD, por ejemplo emulator-5554")
    mode.add_argument("--gpx", type=Path, help="Valida un GPX exportado contra el registro de bloqueo")
    parser.add_argument("--out", type=Path, required=True, help="Directorio para la evidencia")
    parser.add_argument("--package", default="com.walter202.trekkingapp")
    parser.add_argument("--adb", default=shutil.which("adb") or "adb")
    parser.add_argument("--count", type=int, default=7)
    parser.add_argument("--seconds", type=float, default=4.5)
    parser.add_argument("--lat", type=float, default=-16.518784)
    parser.add_argument("--lng", type=float, default=-68.114406)
    args = parser.parse_args()
    check_gpx(args) if args.gpx else capture(args)
