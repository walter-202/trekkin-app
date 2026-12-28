import { PMTiles, Protocol } from "pmtiles";
import { readMapRange } from "../persistence/offlineFiles.web";
import { localMapRuntime } from "./localMapRuntime";

let runtime: Promise<typeof import("maplibre-gl")> | undefined;

function moduleUrl(source: string) {
  return URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
}

// Each Source only retains its generation key, never the whole archive or an expiring download URL.
const MAX_PMTILES_HANDLES = 16;

function registerPMTiles(lib: typeof import("maplibre-gl")) {
  const protocol = new Protocol();
  const activeKeys: string[] = [];
  lib.addProtocol("pmtiles", (request, abort) => {
    const path = request.url.match(
      /^pmtiles:\/\/(indexeddb:\/\/.+?\.pmtiles)(?:\/\d+\/\d+\/\d+)?$/,
    )?.[1];
    if (path) {
      if (!protocol.get(path)) {
        // Evict stale generations for the same route or oldest handles beyond cap.
        const routePrefix = path.replace(/\/generations\/[^/]+\/[^/]+$/, "/");
        for (let i = activeKeys.length - 1; i >= 0; i--) {
          const prev = activeKeys[i];
          if (prev !== path && prev.startsWith(routePrefix)) {
            protocol.tiles.delete(prev);
            activeKeys.splice(i, 1);
          }
        }
        while (activeKeys.length >= MAX_PMTILES_HANDLES) {
          const oldest = activeKeys.shift();
          if (oldest) protocol.tiles.delete(oldest);
        }
        protocol.add(
          new PMTiles({
            getKey: () => path,
            getBytes: (offset, length) => readMapRange(path, offset, length),
          }),
        );
        activeKeys.push(path);
      }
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
    let settled = false;
    const cleanup = () => {
      clearTimeout(timeout);
      script.remove();
      URL.revokeObjectURL(url);
    };
    const fail = (message = "No se pudo iniciar el mapa local.") => {
      if (settled) return;
      settled = true;
      cleanup();
      URL.revokeObjectURL(worker);
      runtime = undefined;
      reject(new Error(message));
    };
    const timeout = setTimeout(
      () => fail("El mapa local excedió el tiempo de inicio."),
      10000,
    );
    script.type = "module";
    script.id = "trekkin-map-runtime";
    script.textContent =
      "const el = document.getElementById('trekkin-map-runtime');" +
      "import(" +
      JSON.stringify(url) +
      ").then((lib) => {" +
      "lib.setWorkerUrl(" +
      JSON.stringify(worker) +
      ");" +
      "el?.dispatchEvent(new CustomEvent('ready', { detail: lib }));" +
      "}).catch((err) => {" +
      "el?.dispatchEvent(new CustomEvent('fail', { detail: err?.message || 'import error' }));" +
      "});";
    script.addEventListener(
      "ready",
      (event) => {
        if (settled) return;
        settled = true;
        cleanup();
        const lib = (event as CustomEvent).detail;
        registerPMTiles(lib);
        resolve(lib);
      },
      { once: true },
    );
    script.addEventListener(
      "fail",
      () => fail("No se pudo iniciar el mapa local."),
      { once: true },
    );
    script.onerror = () => fail("No se pudo iniciar el mapa local.");
    document.head.appendChild(script);
  });
  return runtime;
}
