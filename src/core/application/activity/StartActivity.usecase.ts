import { suggestRouteDifficulty } from "../../domain/calculations";
import { computeElevationStats } from "../../domain/trackFormats";
import type { Coordinates, RouteModel, TrekkinActivity } from "../../domain/types";
import type { OfflineRoute } from "../../domain/offline";
import type { LiveActivity, LiveRouteInfo } from "../../domain/activity";
import { toLiveRouteInfo } from "../../domain/activity";
import { decodePolyline6 } from "../../domain/routePreview";

/**
 * HU-06 — Seleccionar y preparar una ruta publicada para realizar el recorrido.
 * Valida que la ruta exista, esté publicada y tenga un trazado usable (vía
 * `preview` polyline6 en rutas publicadas o `waypoints` en rutas legacy) antes
 * de permitir continuar. No persiste nada todavía (la actividad se guarda al finalizar).
 */

export interface StartActivityPorts {
  getRoute: (id: string) => Promise<RouteModel | null>;
}

function isValidTracePoint(point: Coordinates | undefined): point is Coordinates {
  return (
    point != null &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    point.lat >= -90 &&
    point.lat <= 90 &&
    point.lng >= -180 &&
    point.lng <= 180
  );
}

function resolveUsableTrace(route: RouteModel): Coordinates[] {
  const legacyWaypoints = Array.isArray(route.waypoints)
    ? route.waypoints.filter(isValidTracePoint)
    : [];
  if (legacyWaypoints.length >= 2) {
    return legacyWaypoints;
  }

  if (route.preview?.polyline) {
    try {
      const decoded = decodePolyline6(route.preview.polyline).filter(
        isValidTracePoint,
      );
      if (decoded.length >= 2) {
        return decoded;
      }
    } catch {
      return [];
    }
  }

  return [];
}

export function makeActivityId(): string {
  return `activity-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface StartActivityArgs {
  routeId: string;
  userId: string;
  userName: string;
}

export async function StartActivityUseCase(
  args: StartActivityArgs,
  ports: StartActivityPorts,
): Promise<LiveActivity> {
  const route = await ports.getRoute(args.routeId);
  if (!route || route.status !== "published") {
    throw new Error("Esta ruta ya no está disponible.");
  }

  const trace = resolveUsableTrace(route);
  const hasValidTrace =
    Boolean(route.startPoint) && Boolean(route.endPoint) && trace.length >= 2;
  if (!hasValidTrace) {
    throw new Error(
      "La ruta no tiene un trazado válido para realizar el recorrido.",
    );
  }

  return prepare(args, toLiveRouteInfo({ ...route, waypoints: trace }));
}

/** A downloaded manifest is a local snapshot, never a new publication. */
export function startDownloadedActivity(
  args: StartActivityArgs,
  pack: OfflineRoute,
): LiveActivity {
  if (pack.routeId !== args.routeId || pack.manifestVersion !== 2 ||
      !isValidTracePoint(pack.startPoint) || !isValidTracePoint(pack.endPoint) ||
      !Array.isArray(pack.trail) || pack.trail.length < 2 || !pack.trail.every(isValidTracePoint)) {
    throw new Error("El recorrido guardado está incompleto. Descarga de nuevo la ruta.");
  }
  return prepare(args, {
    fromDownload: true,
    routeId: pack.routeId,
    routeTitle: pack.title,
    description: pack.description,
    startPoint: pack.startPoint,
    endPoint: pack.endPoint,
    waypoints: pack.trail,
    checkpoints: pack.checkpoints,
    distanceKm: pack.distanceKm,
    durationMinutes: pack.durationMinutes,
    difficulty: pack.difficulty,
  });
}

/** A private trace can guide a new activity. Never pass it off as a published route. */
export type RecordedRouteSource = {
  recording: Pick<TrekkinActivity, "userId" | "routeTitle" | "recordedPoints" | "durationSeconds">;
};

export function startRecordedActivity(
  uid: string,
  userName: string,
  { recording }: RecordedRouteSource,
): LiveActivity {
  if (!uid || recording.userId !== uid) throw new Error("Este recorrido pertenece a otra cuenta.");
  const points = recording.recordedPoints;
  if (points.length < 2 || !points.every(isValidTracePoint)) {
    throw new Error("Se necesitan al menos dos puntos GPS válidos para repetir este recorrido.");
  }
  const { totalDistanceKm, elevationGainM } = computeElevationStats(points);
  if (totalDistanceKm <= 0) throw new Error("Este trazado no tiene distancia suficiente para usarlo como guía.");
  const routeId = `free-replay-${makeActivityId()}`;
  // Keep the private ID namespace and use the explicit 'route' origin for guidance.
  return prepare({ routeId, userId: uid, userName }, {
    routeId,
    routeTitle: recording.routeTitle,
    description: "Guía personal basada en tu trazado GPS. Comprueba las condiciones antes de salir.",
    startPoint: { name: "Inicio del recorrido", lat: points[0].lat, lng: points[0].lng },
    endPoint: { name: "Fin del recorrido", lat: points.at(-1)!.lat, lng: points.at(-1)!.lng },
    waypoints: points.map(({ lat, lng, altitude, segmentStart }) => ({
      lat, lng, ...(altitude != null && { altitude }), ...(segmentStart && { segmentStart }),
    })),
    checkpoints: [],
    distanceKm: totalDistanceKm,
    durationMinutes: Math.max(1, Math.round(recording.durationSeconds / 60)),
    difficulty: suggestRouteDifficulty(totalDistanceKm, elevationGainM),
  });
}

function prepare(args: StartActivityArgs, route: LiveRouteInfo): LiveActivity {
  const now = Date.now();
  const activity: LiveActivity = {
    id: makeActivityId(),
    userId: args.userId,
    userName: args.userName,
    origin: "route",
    route,
    phase: "ready",
    startedAt: null,
    lastResumedAt: null,
    accumulatedActiveMs: 0,
    recordedPoints: [],
    completedCheckpoints: [],
    createdAt: now,
    updatedAt: now,
  };
  return activity;
}
