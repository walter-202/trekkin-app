import { loadMapLibre } from "../../../infrastructure/map/mapLibre.web";
import React, { createElement, useEffect, useMemo, useRef } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { AndeanTheme } from "../../theme";
import type { TrekMapProps } from "./TrekMap.types";
import { buildTrekMapScene } from "./buildTrekMapScene";
import {
  DEFAULT_CENTER,
  DEFAULT_ZOOM,
  buildOfflineVectorStyle,
} from "../../../infrastructure/map/mapStyle";
import {
  shouldFitBounds,
  type TrekMapScene,
} from "../../../infrastructure/map/mapBridge";
import { WAYPOINT_CSS, sameWaypoint } from "./waypointHandle";
import { buildCalloutHtml, CALLOUT_CSS } from "./markerCallout";

const PUCK_CSS = `
.trekkin-user-puck {
  position: relative;
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.user-cone-wrap {
  position: absolute;
  width: 96px;
  height: 96px;
  top: -24px;
  left: -24px;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  transition: transform 0.25s cubic-bezier(0.2, 0, 0.2, 1);
  transform-origin: 50% 50%;
}
.user-cone-svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}
.user-halo {
  position: absolute;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: rgba(37, 99, 235, 0.28);
  animation: trekkin-pulse 2s infinite ease-out;
  pointer-events: none;
}
.user-dot {
  position: relative;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: ${AndeanTheme.mapPalette.userPuck};
  border: 2.5px solid ${AndeanTheme.mapPalette.userPuckBorder};
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
  pointer-events: none;
}
@media (prefers-reduced-motion: reduce) {
    .user-halo { animation: none; }
    .user-cone-wrap { transition: none; }
  }
  @keyframes trekkin-pulse {
  0% { transform: scale(1); opacity: 0.85; }
  70% { transform: scale(2.4); opacity: 0; }
  100% { transform: scale(2.4); opacity: 0; }
}
`;

function packUrlOf(scene: TrekMapScene): string | null {
  if (scene.offlinePack?.kind !== "pmtiles") return null;
  return scene.offlinePack.protocolUrl;
}

function styleKeyOf(scene: TrekMapScene): string {
  const packUrl = packUrlOf(scene);
  return packUrl ? `pack:${packUrl}` : `theme:${scene.mapTheme}`;
}

/** Estilo online de la escena: URL vectorial o inline satelital. */
function onlineStyleOf(scene: TrekMapScene): string | Record<string, unknown> {
  if (scene.mapTheme === "satellite" && scene.satelliteStyle) {
    return scene.satelliteStyle;
  }
  return scene.styleUrl;
}

function isTransientMapError(
  event: { error?: unknown; tile?: unknown; sourceId?: unknown },
  hasOfflinePack: boolean,
): boolean {
  if (hasOfflinePack) return false;
  if (event?.tile) return true;
  const msg = String(
    (event?.error as { message?: unknown } | undefined)?.message ??
      event?.error ??
      "",
  ).toLowerCase();
  if (!msg) return false;
  if (
    msg.includes("glyph") ||
    msg.includes("sprite") ||
    msg.includes("font") ||
    msg.includes("pbf")
  ) {
    return true;
  }
  if (
    !hasOfflinePack &&
    (event?.sourceId === "esri-imagery" || event?.sourceId === "openmaptiles") &&
    !msg.includes("pmtiles") &&
    (msg.includes("failed to fetch") ||
      msg.includes("ajaxerror") ||
      msg.includes("status of 404") ||
      msg.includes("status of 0") ||
      msg.includes("tile"))
  ) {
    return true;
  }
  return false;
}

const emptyFeatures = { type: "FeatureCollection", features: [] };

function markerData(scene: TrekMapScene) {
  const nonUser = scene.markers.filter((m) => m.kind !== "user");
  return {
    type: "FeatureCollection" as const,
    features: nonUser.map((m) => ({
      type: "Feature" as const,
      properties: {
        kind: m.kind,
        label: m.label ?? "",
        notes: m.notes ?? "",
        id: m.id,
      },
      geometry: { type: "Point" as const, coordinates: [m.lng, m.lat] },
    })),
  };
}

function updateUserPuck(
  map: any,
  maplibregl: any,
  scene: TrekMapScene,
  puckRef: React.MutableRefObject<{ marker: any; coneWrap: any } | null>,
): void {
  const userLoc =
    scene.userLocation ?? scene.markers.find((m) => m.kind === "user") ?? null;
  if (
    !userLoc ||
    typeof userLoc.lat !== "number" ||
    typeof userLoc.lng !== "number"
  ) {
    if (puckRef.current?.marker) {
      puckRef.current.marker.remove();
      puckRef.current = null;
    }
    return;
  }
  if (!puckRef.current) {
    const container = document.createElement("div");
    container.className = "trekkin-user-puck";

    const coneWrap = document.createElement("div");
    coneWrap.className = "user-cone-wrap";
    coneWrap.style.display = "none";
    coneWrap.innerHTML = `<svg class="user-cone-svg" viewBox="0 0 96 96">
      <defs>
        <radialGradient id="puck-cone-grad-web" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${AndeanTheme.mapPalette.userPuck}" stop-opacity="0.55"/>
          <stop offset="45%" stop-color="${AndeanTheme.mapPalette.userPuckCone}" stop-opacity="0.25"/>
          <stop offset="100%" stop-color="${AndeanTheme.mapPalette.userPuckCone}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <path d="M 48 48 L 25 8.16 A 46 46 0 0 1 71 8.16 Z" fill="url(#puck-cone-grad-web)"/>
    </svg>`;
    container.appendChild(coneWrap);

    const halo = document.createElement("div");
    halo.className = "user-halo";
    container.appendChild(halo);

    const dot = document.createElement("div");
    dot.className = "user-dot";
    container.appendChild(dot);

    const marker = new maplibregl.Marker({
      element: container,
      anchor: "center",
    });
    puckRef.current = { marker, coneWrap };
  }

  const { marker, coneWrap } = puckRef.current;
  marker.setLngLat([userLoc.lng, userLoc.lat]);
  if (!marker._map) {
    marker.addTo(map);
  }
  if (coneWrap) {
    if (typeof userLoc.heading === "number" && !isNaN(userLoc.heading)) {
      coneWrap.style.display = "flex";
      coneWrap.style.transform = `rotate(${userLoc.heading}deg)`;
    } else {
      coneWrap.style.display = "none";
    }
  }
}

function ensureLayers(map: any): void {
  if (!map.getSource("trekkin-trail")) {
    map.addSource("trekkin-trail", { type: "geojson", data: emptyFeatures });
    map.addLayer({
      id: "trekkin-trail-line",
      type: "line",
      source: "trekkin-trail",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": AndeanTheme.colors.primaryLight, "line-width": 4 },
    });
  }
  if (!map.getSource("trekkin-track")) {
    map.addSource("trekkin-track", { type: "geojson", data: emptyFeatures });
    map.addLayer({
      id: "trekkin-track-line",
      type: "line",
      source: "trekkin-track",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": AndeanTheme.colors.trackOrange, "line-width": 4 },
    });
  }
  if (!map.getSource("trekkin-markers")) {
    map.addSource("trekkin-markers", {
      type: "geojson",
      data: emptyFeatures,
    });
    map.addLayer({
      id: "trekkin-markers-circle",
      type: "circle",
      source: "trekkin-markers",
      paint: {
        "circle-radius": 10,
        "circle-color": [
          "match",
          ["get", "kind"],
          "start",
          AndeanTheme.colors.primary,
          "end",
          AndeanTheme.colors.amberLight,
          "user",
          AndeanTheme.colors.trackOrange,
          AndeanTheme.colors.amber,
        ],
        "circle-stroke-width": 2,
        "circle-stroke-color": AndeanTheme.colors.white,
      },
    });
  }
}

function paintScene(
  map: any,
  scene: TrekMapScene,
  maplibregl?: any,
  puckRef?: React.MutableRefObject<{ marker: any; coneWrap: any } | null>,
): void {
  ensureLayers(map);
  map.getSource("trekkin-trail")?.setData(scene.trail);
  map.getSource("trekkin-track")?.setData(scene.track);
  map.getSource("trekkin-markers")?.setData(markerData(scene));
  if (maplibregl && puckRef) {
    updateUserPuck(map, maplibregl, scene, puckRef);
  }
  if (scene.interactive === false) {
    map.dragPan.disable();
    map.scrollZoom.disable();
    map.touchZoomRotate.disable();
  } else {
    map.dragPan.enable();
    map.scrollZoom.enable();
    map.touchZoomRotate.enable();
  }
  if (
    shouldFitBounds(scene.bounds, scene.followUser, map.__trekkinFirstFitDone)
  ) {
    map.fitBounds(scene.bounds!, {
      padding: 40,
      duration: scene.followUser === true ? 0 : 400,
      maxZoom: 15,
    });
    // Leaving GPS focus fits the complete route once, then respects manual pans.
    map.__trekkinFirstFitDone = scene.followUser === false;
  }
}

/**
 * MapLibre GL JS en el DOM — `pnpm start` → web → localhost.
 */
export const TrekMap: React.FC<TrekMapProps> = (props) => {
  const {
    height = 280,
    style,
    interactive = true,
    accessibilityLabel,
    children,
    onPress,
    onPressCoordinate,
    onMapReady,
    onMapError,
  } = props;

  const hostRef = useRef<any>(null);
  const mapRef = useRef<any>(null);
  const maplibreRef = useRef<any>(null);
  const puckRef = useRef<{ marker: any; coneWrap: any } | null>(null);
  const scene = useMemo(() => buildTrekMapScene(props), [props]);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const pressRef = useRef({ onPress, onPressCoordinate, interactive });
  pressRef.current = { onPress, onPressCoordinate, interactive };
  const waypointRef = useRef<import("maplibre-gl").Marker | null>(null);
  const moveRef = useRef(props.onMoveWaypoint);
  moveRef.current = props.onMoveWaypoint;
  const syncWaypoint = () => {
    waypointRef.current?.remove();
    waypointRef.current = null;
    const from = sceneRef.current.editableWaypoint;
    const map = mapRef.current;
    if (!from || !map || !mapLoadedRef.current) return;
    const el = document.createElement("div");
    el.className = "trekkin-waypoint";
    el.dataset.number = String(from.index + 1);
    el.setAttribute("aria-label", "Punto intermedio " + el.dataset.number);
    el.addEventListener("click", event => event.stopPropagation());
    const pin: import("maplibre-gl").Marker = new maplibreRef.current.Marker({
      element: el, draggable: true, clickTolerance: 6,
    });
    pin.setLngLat([from.lng, from.lat]).addTo(map);
    pin.on("dragend", () => {
      if (!sameWaypoint(from, sceneRef.current.editableWaypoint)) return;
      const { lat, lng } = pin.getLngLat().wrap();
      moveRef.current?.(from.index, { lat, lng });
    });
    waypointRef.current = pin;
  };
  const selected = scene.editableWaypoint;
  useEffect(syncWaypoint, [selected?.index, selected?.lat, selected?.lng]);
  const callbacksRef = useRef({ onMapReady, onMapError });
  callbacksRef.current = { onMapReady, onMapError };
  const offlineKey = packUrlOf(scene);
  const packUrlRef = useRef<string | null>(offlineKey);
  const activeStyleKeyRef = useRef<string>(styleKeyOf(scene));
  const mapLoadedRef = useRef(false);
  const switchingRef = useRef(false);
  const checkedPackRef = useRef<string | null>(null);
  const styleRequestIdRef = useRef(0);
  const cleanupPendingStyleRef = useRef<(() => void) | null>(null);

  const scheduleOfflineCoverageCheck = (
    map: any,
    packUrl: string,
    hasBounds: boolean,
  ): void => {
    if (!hasBounds || checkedPackRef.current === packUrl) return;
    checkedPackRef.current = packUrl;
    map.once("idle", () => {
      if (packUrlRef.current !== packUrl || mapRef.current !== map) return;
      const layers = map
        .getStyle()
        .layers.filter((layer: { source?: string }) => layer.source === "openmaptiles")
        .map((layer: { id: string }) => layer.id);
      if (map.queryRenderedFeatures({ layers }).length > 0) {
        callbacksRef.current.onMapReady?.(true);
      } else {
        callbacksRef.current.onMapError?.(
          new Error("El mapa guardado no cubre este recorrido."),
        );
      }
    });
  };

  const applySceneWithPack = (map: any, next: TrekMapScene): void => {
    const nextUrl = packUrlOf(next);
    const nextKey = styleKeyOf(next);
    if (nextKey === activeStyleKeyRef.current) {
      if (switchingRef.current) return;
      try {
        paintScene(map, next, maplibreRef.current, puckRef);
        if (nextUrl) {
          scheduleOfflineCoverageCheck(map, nextUrl, Boolean(next.bounds));
        }
      } catch {
        // Style may still be settling; the pending listener will paint it.
      }
      return;
    }

    // Cancel any previous style switch listeners so consecutive/rapid switches never stall.
    cleanupPendingStyleRef.current?.();
    cleanupPendingStyleRef.current = null;

    const requestId = ++styleRequestIdRef.current;
    const previousKey = activeStyleKeyRef.current;
    const previousPackUrl = packUrlRef.current;
    const styleBefore = map.style;
    let sawUnloaded = false;
    let setStyleReturned = false;
    let finished = false;

    activeStyleKeyRef.current = nextKey;
    packUrlRef.current = nextUrl;
    switchingRef.current = true;

    const cleanup = () => {
      map.off?.("style.load", finishStyleSwitch);
      map.off?.("styledata", onStyleData);
      if (cleanupPendingStyleRef.current === cleanup) {
        cleanupPendingStyleRef.current = null;
      }
    };

    const finishStyleSwitch = () => {
      if (finished || requestId !== styleRequestIdRef.current) return;
      const prevFirstFit = map.__trekkinFirstFitDone;
      map.__trekkinFirstFitDone = false;
      try {
        paintScene(map, sceneRef.current, maplibreRef.current, puckRef);
      } catch {
        map.__trekkinFirstFitDone = prevFirstFit;
        // MapLibre can emit styledata before addSource/addLayer is allowed; retry on next event.
        return;
      }
      finished = true;
      cleanup();
      switchingRef.current = false;
      checkedPackRef.current = null;
      if (nextUrl) {
        scheduleOfflineCoverageCheck(
          map,
          nextUrl,
          Boolean(sceneRef.current.bounds),
        );
      } else {
        callbacksRef.current.onMapReady?.(false);
      }
    };

    const onStyleData = () => {
      if (finished || !setStyleReturned || requestId !== styleRequestIdRef.current) {
        return;
      }
      const isLoaded = Boolean(map.isStyleLoaded?.() || map.style?._loaded);
      if (!isLoaded) {
        sawUnloaded = true;
        return;
      }
      if (sawUnloaded || map.style !== styleBefore) {
        finishStyleSwitch();
      }
    };

    cleanupPendingStyleRef.current = cleanup;
    map.on?.("style.load", finishStyleSwitch);
    map.on?.("styledata", onStyleData);
    try {
      map.setStyle(
        nextUrl ? buildOfflineVectorStyle(nextUrl) : onlineStyleOf(next),
        { diff: false },
      );
      setStyleReturned = true;
      if (!map.isStyleLoaded?.()) {
        sawUnloaded = true;
      }
    } catch (error) {
      cleanup();
      activeStyleKeyRef.current = previousKey;
      packUrlRef.current = previousPackUrl;
      switchingRef.current = false;
      try {
        paintScene(map, next, maplibreRef.current, puckRef);
      } catch {
        // Best-effort repaint on synchronous setStyle failure.
      }
      callbacksRef.current.onMapError?.(
        error instanceof Error
          ? error
          : new Error("No se pudo cambiar el estilo del mapa."),
      );
    }
  };

  useEffect(() => {
    let cancelled = false;
    const node = hostRef.current;
    if (!node) return;

    void (async () => {
      try {
        const maplibregl = await loadMapLibre(CALLOUT_CSS + PUCK_CSS + WAYPOINT_CSS);
        maplibreRef.current = maplibregl;
        if (cancelled || !hostRef.current) return;
        const initialPack = packUrlOf(sceneRef.current);
        packUrlRef.current = initialPack;
        activeStyleKeyRef.current = styleKeyOf(sceneRef.current);
        mapLoadedRef.current = false;
        const map: any = new maplibregl.Map({
          container: hostRef.current,
          style: (initialPack
            ? buildOfflineVectorStyle(initialPack)
            : onlineStyleOf(sceneRef.current)) as import("maplibre-gl").MapOptions["style"],
          center: DEFAULT_CENTER,
          zoom: DEFAULT_ZOOM,
          attributionControl: {},
        });
        mapRef.current = map;
        map.on("load", () => {
          if (cancelled) return;
          mapLoadedRef.current = true;
          syncWaypoint();
          checkedPackRef.current = null;
          paintScene(map, sceneRef.current, maplibreRef.current, puckRef);
          if (initialPack) {
            // A loaded style by itself does not prove the archive contains visible tiles;
            // wait until bounds are fitted so routes outside DEFAULT_CENTER aren't mischecked.
            if (sceneRef.current.bounds) {
              scheduleOfflineCoverageCheck(map, initialPack, true);
            }
          } else callbacksRef.current.onMapReady?.(false);
          if (styleKeyOf(sceneRef.current) !== activeStyleKeyRef.current) {
            applySceneWithPack(map, sceneRef.current);
          }
        });
        map.on(
          "error",
          (event: { error?: unknown; tile?: unknown; sourceId?: unknown }) => {
            if (isTransientMapError(event, Boolean(packUrlRef.current))) return;
            if (switchingRef.current) {
              cleanupPendingStyleRef.current?.();
              cleanupPendingStyleRef.current = null;
              activeStyleKeyRef.current = "";
              switchingRef.current = false;
            }
            const cause = event?.error;
            callbacksRef.current.onMapError?.(
              cause instanceof Error
                ? cause
                : new Error("No se pudo cargar el mapa offline."),
            );
          },
        );
        let popup: any = null;
        map.on(
          "click",
          (e: {
            lngLat: { lat: number; lng: number };
            point: { x: number; y: number };
          }) => {
            const pad = 18;
            let hits: any[] = [];
            try {
              hits = map.queryRenderedFeatures(
                [
                  [e.point.x - pad, e.point.y - pad],
                  [e.point.x + pad, e.point.y + pad],
                ],
                { layers: ["trekkin-markers-circle"] },
              );
            } catch {
              hits = [];
            }
            if (hits.length) {
              const feature = hits[0];
              const geom = feature.geometry as {
                type?: string;
                coordinates?: [number, number];
              };
              if (geom.type !== "Point" || !geom.coordinates) return;
              const props = feature.properties ?? {};
              popup?.remove?.();
              popup = new maplibregl.Popup({
                closeButton: true,
                closeOnClick: true,
                offset: 14,
                className: "trekkin-popup",
                maxWidth: "240px",
              })
                .setLngLat(geom.coordinates)
                .setHTML(buildCalloutHtml(props.kind, props.label, props.notes))
                .addTo(map);
              return;
            }
            const current = pressRef.current;
            if (!current.interactive) return;
            const point = { lat: e.lngLat.lat, lng: e.lngLat.lng };
            current.onPress?.(point);
            current.onPressCoordinate?.(point);
          },
        );
      } catch (error) {
        callbacksRef.current.onMapError?.(
          error instanceof Error
            ? error
            : new Error("No se pudo inicializar el mapa offline."),
        );
      }
    })();

    return () => {
      cancelled = true;
      cleanupPendingStyleRef.current?.();
      cleanupPendingStyleRef.current = null;
      switchingRef.current = false;
      mapLoadedRef.current = false;
      waypointRef.current?.remove();
      waypointRef.current = null;
      puckRef.current?.marker?.remove?.();
      puckRef.current = null;
      mapRef.current?.remove?.();
      mapRef.current = null;
    };
    // El pack debe tomar el control incluso si el mapa online nunca terminó de cargar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offlineKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    applySceneWithPack(map, scene);
  }, [scene]);

  const containerStyle: StyleProp<ViewStyle> = [
    styles.container,
    { height },
    style,
  ];

  return (
    <View
      style={containerStyle}
      accessibilityLabel={accessibilityLabel || "Mapa interactivo de la ruta"}
    >
      {createElement("div", {
        ref: hostRef,
        style: {
          width: "100%",
          height: "100%",
          background: AndeanTheme.colors.backgroundSecondary,
        },
      })}
      {children}
    </View>
  );
};

export default TrekMap;

const styles = StyleSheet.create({
  container: {
    width: "100%",
    borderRadius: AndeanTheme.borderRadius.lg,
    overflow: "hidden",
    backgroundColor: AndeanTheme.colors.backgroundSecondary,
    position: "relative",
  },
});
