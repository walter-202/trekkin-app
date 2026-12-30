/**
 * Protocolo RN ↔ MapLibre (WebView nativo o GL JS en web).
 * Las vistas no hablan con el motor: mandan TrekMapScene.
 */
import type { OnlineMapTheme } from "./mapStyle";

export type LngLat = [number, number];

export type SceneMarkerKind = "start" | "end" | "checkpoint" | "user";

export interface SceneMarker {
  id: string;
  lat: number;
  lng: number;
  kind: SceneMarkerKind;
  label?: string;
  notes?: string;
  heading?: number;
}

export interface TrekMapOfflinePack {
  kind: "pmtiles" | "mbtiles";
  protocolUrl: string | null;
  message: string | null;
}

/** A separate GeoJSON feature for each uninterrupted stretch of a GPX or GPS track. */
export interface SceneLines {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    properties: Record<string, never>;
    geometry: { type: "LineString"; coordinates: LngLat[] };
  }>;
}

/** Only the point chosen in the planner has a draggable handle, even on long tracks. */
export interface EditableWaypoint {
  index: number;
  lat: number;
  lng: number;
}

export interface TrekMapScene {
  editableWaypoint?: EditableWaypoint;
  trail: SceneLines;
  track: SceneLines;
  markers: SceneMarker[];
  userLocation?: { lat: number; lng: number; heading?: number } | null;
  bounds: [LngLat, LngLat] | null;
  interactive: boolean;
  styleUrl: string;
  /** Variante online (dark/light/satellite). Default light. */
  mapTheme: OnlineMapTheme;
  /** Estilo inline solo cuando mapTheme es satellite; null en vectorial. */
  satelliteStyle: Record<string, unknown> | null;
  /** Pack de fondo HU-04. Null = estilo online OpenFreeMap. */
  offlinePack: TrekMapOfflinePack | null;
  followUser?: boolean;
}

export function shouldFitBounds(
  bounds: TrekMapScene["bounds"],
  followUser: boolean | undefined,
  firstFitDone: boolean,
): boolean {
  return bounds !== null && (followUser !== false || !firstFitDone);
}

export type MapToHostEvent =
  | { type: "requestScene" }
  | { type: "mapReady"; payload?: { offlinePackReady?: boolean } }
  | { type: "packRange"; payload: { requestId: number; offset: number; length: number } }
  | { type: "waypointMove"; payload: { from: EditableWaypoint; lat: number; lng: number } }
  | { type: "mapPress"; payload: { lat: number; lng: number } }
  | { type: "error"; payload: { message: string } };
