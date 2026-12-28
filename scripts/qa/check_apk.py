"""Inspect a signed Trekkin APK with Android SDK Build Tools 36 or newer."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile


def inspect(apk: Path, tools: Path) -> dict:
    def run(tool, *args):
        return subprocess.run([str(tools / tool), *args], check=True, text=True,
                              stdout=subprocess.PIPE).stdout

    expected = json.loads((Path(__file__).resolve().parents[2] / "app.json").read_text())["expo"]
    package = expected["android"]["package"]
    signature = run("apksigner", "verify", "--verbose", apk)
    run("zipalign", "-c", "-P", "16", "4", apk)
    badging = run("aapt", "dump", "badging", apk)
    manifest = run("aapt", "dump", "xmltree", apk, "AndroidManifest.xml")
    permissions = set(re.findall(r"uses-permission(?:-sdk-\d+)?: name='([^']+)'", badging))
    required = {"android.permission." + item for item in (
        "ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION", "ACCESS_BACKGROUND_LOCATION",
        "FOREGROUND_SERVICE", "FOREGROUND_SERVICE_LOCATION", "CAMERA", "POST_NOTIFICATIONS",
        "INTERNET"
    )}
    blocked = {"android.permission.RECORD_AUDIO", "android.permission.SYSTEM_ALERT_WINDOW"}
    if (required - permissions) or (blocked & permissions):
        raise ValueError(f"Permisos ausentes {required - permissions}, inesperados {blocked & permissions}")
    if f"package: name='{package}'" not in badging or "application-debuggable" in badging:
        raise ValueError("Identificador incorrecto o APK de depuración")
    version_code = int(re.search(r"versionCode='(\d+)'", badging)[1])
    if version_code != expected["android"]["versionCode"] or f"versionName='{expected['version']}'" not in badging:
        raise ValueError("El APK no coincide con la versión de app.json")
    services = re.findall(r"(?ms)^ +E: service\b.*?(?=^ +E: |\Z)", manifest)
    location_services = ["expo.modules.location.services.LocationTaskService", "trekkin.gps.TrekkinGpsService"]
    for name in location_services:
        if not any(name in service and
               re.search(r"foregroundServiceType.*0x0*8\b", service) and
               re.search(r"android:exported.*0x0+\b", service) for service in services):
            raise ValueError(f"Falta el servicio de ubicación privado en primer plano {name}")
    if "emulator_network" in manifest or "android:networkSecurityConfig" in manifest:
        raise ValueError("Configuración de red de pruebas")
    with ZipFile(apk) as contents:
        corrupted = contents.testzip()
        if corrupted:
            raise ValueError(f"Archivo dañado {corrupted}")
        bundle = contents.read("assets/index.android.bundle")
        if not bundle or any(tag in bundle for tag in (b"demo-trekkin", b"127.0.0.1:9099", b"AVD-GPX-")):
            raise ValueError("Bundle vacío o conectado al emulador local")
        architectures = sorted({s.split("/")[1] for s in contents.namelist() if s.startswith("lib/")})
        if "arm64-v8a" not in architectures:
            raise ValueError("Falta soporte para arm64-v8a")
    return {
        "package": package, "version": re.search(r"versionName='([^']+)'", badging)[1],
        "minSdk": re.search(r"sdkVersion:'(\d+)'", badging)[1],
        "targetSdk": re.search(r"targetSdkVersion:'(\d+)'", badging)[1],
        "architectures": architectures, "permissions": sorted(permissions),
        "signature": [s for s in signature.splitlines() if s.endswith(": true")],
        "privateLocationService": True, "services": location_services, "versionCode": version_code, "zipalign16KB": True,
        "sha256": hashlib.sha256(apk.read_bytes()).hexdigest(),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    parser.add_argument("--tools", type=Path, help="Android SDK build-tools directory")
    args = parser.parse_args()
    if not args.tools:
        root = Path(os.environ["ANDROID_HOME"]) / "build-tools"
        args.tools = max((p for p in root.iterdir() if re.fullmatch(r"\d+\.\d+\.\d+", p.name)),
                         key=lambda p: tuple(map(int, p.name.split("."))))
    print(json.dumps(inspect(args.apk, args.tools), indent=2))
