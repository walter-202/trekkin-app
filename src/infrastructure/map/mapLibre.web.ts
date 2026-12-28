import { PMTiles, Protocol } from "pmtiles";
import { readMapRange } from "../persistence/offlineFiles.web";
import { localMapRuntime } from "./localMapRuntime";

let runtime: Promise<typeof import("maplibre-gl")> | undefined;

function moduleUrl(source: string) {
  return URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
}

// Each Source only retains its generation key, never the whole archive or an expiring download URL.
function registerPMTiles(lib: typeof import("maplibre-gl")) {
  const protocol = new Protocol();
  lib.addProtocol("pmtiles", (request, abort) => {
    const path = request.url.match(
      /^pmtiles:\/\/(indexeddb:\/\/.+?\.pmtiles)(?:\/\d+\/\d+\/\d+)?$/,
    )?.[1];
    if (path && !protocol.get(path)) {
      protocol.add(
        new PMTiles({
          getKey: () => path,
          getBytes: (offset, length) => readMapRange(path, offset, length),
        }),
      );
    }
    return protocol.tile(request, abort);
  });
}

/** MapLibre 6 uses ES modules. Let the browser import the locally packaged source, outside Metro's JS runtime. */
export function loadMapLibre(extraCss: string) {
  if (runtime) return runtime;
  runtime = new Promise<typeof import("maplibre-gl")>((resolve, reject) => {
    if (!document.getElementById("trekkin-map-style")) {
      const style = document.createElement("style");
      style.id = "trekkin-map-style";
      style.textContent = localMapRuntime.css + "\n" + extraCss;
      document.head.appendChild(style);
    }
    const url = moduleUrl(localMapRuntime.module);
    const worker = moduleUrl(localMapRuntime.worker);
    const script = document.createElement("script");
    const cleanup = () => {
      script.remove();
      URL.revokeObjectURL(url);
    };
    script.type = "module";
    script.textContent =
      "import * as lib from " +
      JSON.stringify(url) +
      ";" +
      "lib.setWorkerUrl(" +
      JSON.stringify(worker) +
      ");" +
      "document.getElementById('trekkin-map-runtime').dispatchEvent(new CustomEvent('ready', { detail: lib }));";
    script.id = "trekkin-map-runtime";
    script.addEventListener(
      "ready",
      (event) => {
        cleanup();
        const lib = (event as CustomEvent).detail;
        registerPMTiles(lib);
        resolve(lib);
      },
      { once: true },
    );
    script.onerror = () => {
      cleanup();
      URL.revokeObjectURL(worker);
      runtime = undefined;
      reject(new Error("No se pudo iniciar el mapa local."));
    };
    document.head.appendChild(script);
  });
  return runtime;
}
