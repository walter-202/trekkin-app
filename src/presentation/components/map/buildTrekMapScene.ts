import { splitTrackSegments } from "../../../core/domain/trackFormats";
import type { Coordinates } from "../../../core/domain/types";
import { computeBoundingBox } from "../../../core/domain/geoBounds";
import { ResolveOfflinePackUseCase } from "../../../core/application/offline/ResolveOfflinePack.usecase";
import type { TrekMapScene, SceneMarker, SceneLines } from "../../../infrastructure/map/mapBridge";
import { DEFAULT_MAP_THEME, resolveOnlineMapStyle } from "../../../infrastructure/map/mapStyle";
import type { TrekMapProps, MapMarker } from "./TrekMap.types";

const toLngLat = (p: { lat: number; lng: number }): [number, number] => [
  p.lng,
  p.lat,
];

/** One-point segments still affect the camera, never the line to the next fix. */
function sceneLines(points: readonly Coordinates[] = []): SceneLines {
  return {
    type: "FeatureCollection",
    features: splitTrackSegments(points)
      .filter((segment) => segment.length >= 2)
      .map((segment) => ({
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: segment.map(toLngLat) },
      })),
  };
}

function boundsFromPoints(
  points: Array<{ lat: number; lng: number }>,
): [[number, number], [number, number]] | null {
  if (points.length === 0) return null;
  const box = computeBoundingBox(points, 0.2);
  return [
    [box.minLng, box.minLat],
    [box.maxLng, box.maxLat],
  ];
}

/**
 * Normaliza TrekMapProps al escenario que pintan WebView y MapLibre GL JS.
 */
export function buildTrekMapScene(props: TrekMapProps): TrekMapScene {
  const trail = sceneLines(props.trail);
  const track = sceneLines(props.track);

  const markers: SceneMarker[] = [];
  if (props.start) {
    markers.push({
      id: "start",
      lat: props.start.lat,
      lng: props.start.lng,
      kind: "start",
      label: props.start.name,
      notes: "Inicio de la caminata",
    });
  }
  if (props.end) {
    markers.push({
      id: "end",
      lat: props.end.lat,
      lng: props.end.lng,
      kind: "end",
      label: props.end.name,
      notes: "Fin de la caminata",
    });
  }

  const extra: MapMarker[] = [
    ...(props.markers ?? []),
    ...(props.pointsOfInterest ?? []),
  ];
  for (const m of extra) {
    if (markers.some((x) => x.id === m.id)) continue;
    markers.push({
      id: m.id,
      lat: m.lat,
      lng: m.lng,
      kind:
        m.type === "user"
          ? "user"
          : m.type === "start"
            ? "start"
            : m.type === "end"
              ? "end"
              : "checkpoint",
      label: m.name,
      notes: m.notes || m.category,
    });
  }

  // Draw navigation pins on top without dropping checkpoints sharing their coordinates.
  markers.sort((a,b) => Number(b.kind === "checkpoint") - Number(a.kind === "checkpoint"));

  const userLocation = props.currentLocation
    ? {
        lat: props.currentLocation.lat,
        lng: props.currentLocation.lng,
        heading: props.currentLocation.heading,
      }
    : null;

  if (props.currentLocation) {
    markers.push({
      id: "user-location",
      lat: props.currentLocation.lat,
      lng: props.currentLocation.lng,
      kind: "user",
      label: "Mi posición",
      heading: props.currentLocation.heading,
    });
  }

  const fitPoints: Array<{ lat: number; lng: number }> =
    props.fitTo && props.fitTo.length > 0
      ? props.fitTo
      : [...(props.trail ?? []), ...(props.track ?? []), ...markers];

  let offlinePack: TrekMapScene["offlinePack"] = null;
  if (props.offlinePackPath) {
    try {
      const resolved = ResolveOfflinePackUseCase({
        path: props.offlinePackPath,
      });
      offlinePack = {
        kind: resolved.kind,
        protocolUrl: resolved.protocolUrl,
        message: resolved.message,
      };
    } catch {
      offlinePack = null;
    }
  }

  const mapTheme = props.mapTheme ?? DEFAULT_MAP_THEME;
  const onlineStyle = resolveOnlineMapStyle(mapTheme);

  return {
    trail,
    track,
    markers,
    editableWaypoint:
      props.interactive !== false && props.onMoveWaypoint ? props.editableWaypoint : undefined,
    userLocation,
    bounds: boundsFromPoints(fitPoints),
    interactive: props.interactive !== false,
    styleUrl: onlineStyle.kind === "url" ? onlineStyle.url : "",
    mapTheme,
    satelliteStyle: onlineStyle.kind === "inline" ? onlineStyle.style : null,
    offlinePack,
    followUser: props.followUser,
  };
}

export function sceneHasGeometry(scene: TrekMapScene): boolean {
  return (
    scene.trail.features.length > 0 || scene.track.features.length > 0 || scene.markers.length > 0
  );
}

export type { Coordinates };
