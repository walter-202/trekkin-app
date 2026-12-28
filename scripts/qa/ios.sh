#!/bin/bash
# Preparación local. No registra cuentas, firma, instala en el teléfono ni publica.
set -euo pipefail
cd "$(dirname "$0")/../.."
case "${1:-prepare}" in
  check)
    python3 scripts/qa/check_prebuild.py . "${2:-ios}"
    ;;
  prepare)
    if [[ "$(uname -s)" != Darwin ]]; then
      echo "Para compilar en iPhone se necesita macOS con Xcode. Consulta docs/IPHONE.md." >&2
      exit 1
    fi
    for tool in node npm pod python3 xcodebuild; do
      command -v "$tool" >/dev/null || { echo "Falta $tool. Consulta docs/IPHONE.md." >&2; exit 1; }
    done
    xcodebuild -version
    if [[ -e ios || -e node_modules ]]; then
      echo "Usa una copia limpia, sin ios ni node_modules. Tu copia actual queda intacta." >&2
      exit 1
    fi
    [[ -f firebase-applet-config.json ]] || { echo "Falta la configuración cliente de Firebase." >&2; exit 1; }
    export EXPO_NO_TELEMETRY=1
    npm ci
    npm run lint
    ./node_modules/.bin/expo prebuild --platform ios --no-install --skip-dependency-update react,react-native
    python3 scripts/qa/check_prebuild.py . ios
    (cd ios && pod install)
    echo "Listo. Elige el equipo, el iPhone y Release en Xcode. Sigue docs/IPHONE.md."
    open ios/*.xcworkspace
    ;;
  *)
    echo "Uso: bash scripts/qa/ios.sh prepare | check [carpeta-ios]" >&2
    exit 2
    ;;
esac
