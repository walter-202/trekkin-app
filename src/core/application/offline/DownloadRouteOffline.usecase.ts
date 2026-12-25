/** Downloads a published route's binary bundle using framework-free ports. */
import type { Coordinates, RouteArtifactKind, RouteArtifactMetadata, RouteModel } from "../../domain/types";
import { buildBasicOfflineInfo, buildMapSnapshot, computeDownloadProgressPercent, DOWNLOAD_STAGES, estimateRouteOfflineSize, isResumableDownloadError, verifyOfflineArtifactBytes, type OfflineArtifactCheck, type OfflineRoute, type OfflineDownloadStage } from "../../domain/offline";
import { OfflineRouteSchema } from "../../domain/offline.schemas";
import { ValidateRoutePublicationUseCase } from "../route/PublishRoute.usecase";

export interface DownloadProgressInfo {
  stage: OfflineDownloadStage;
  bytesWritten?: number;
  bytesExpected?: number;
  progressPercent?: number | null;
  resumed?: boolean;
}
export type DownloadArtifactProgressCallback = (
  progress: Omit<DownloadProgressInfo, "stage">,
) => void;
export type DownloadStageCallback = (stage: OfflineDownloadStage) => void;
export interface DownloadedOfflineArtifact {
  tempPath: string;
  finalPath: string;
  byteSize: number;
  sha256?: string;
  headerBytes?: Uint8Array | number[] | string;
  readTrackPoints?: () => Promise<Coordinates[]>;
  isLocalFallback?: boolean;
  /** True si el PMTiles se copió desde el bundle local de la app (no un fallback inválido). */
  isBundledCopy?: boolean;
  /** True si el PMTiles proviene de CDN/URL sin SHA exacto (validar tamaño mínimo). */
  allowApproximateSize?: boolean;
}
export interface DownloadRouteOfflinePorts {
  downloadArtifact: (
    routeId: string,
    kind: RouteArtifactKind,
    metadata: RouteArtifactMetadata,
    generation?: string,
    onProgress?: DownloadArtifactProgressCallback,
  ) => Promise<DownloadedOfflineArtifact>;
  cleanupArtifact: (path: string) => Promise<void>;
  finalize: (routeId: string, record: OfflineRoute, files: { gpx: DownloadedOfflineArtifact; pmtiles: DownloadedOfflineArtifact }) => Promise<void>;
}
export interface DownloadRouteOfflineOptions {
  onStage?: DownloadStageCallback;
  onProgress?: (progress: DownloadProgressInfo) => void;
  downloadedAt?: number;
}

function toMB(bytes: number): number { return Math.round((bytes / (1024 * 1024)) * 100) / 100; }
function headerString(header?: Uint8Array | number[] | string): string {
  if (header == null) return "";
  if (typeof header === "string") return header;
  const bytes = header instanceof Uint8Array ? header : Uint8Array.from(header);
  return String.fromCharCode(...bytes.slice(0, 8));
}
function verifyArtifact(kind: RouteArtifactKind, expected: RouteArtifactMetadata, actual: DownloadedOfflineArtifact, trackPointCount?: number): void {
  if (!actual.tempPath || !actual.finalPath) throw new Error(`La descarga de ${kind} no produjo un archivo temporal válido.`);
  const check: OfflineArtifactCheck = {
    kind,
    expectedByteSize: expected.byteSize,
    actualByteSize: actual.byteSize,
    headerPrefix: headerString(actual.headerBytes),
    isLocalFallback: actual.isLocalFallback,
    isBundledCopy: actual.isBundledCopy,
    allowApproximateSize:
      kind === "pmtiles" &&
      !expected.sha256 &&
      (Boolean(expected.downloadUrl) || Boolean(actual.allowApproximateSize)),
    ...(expected.sha256 ? { expectedSha256: expected.sha256 } : {}),
    ...(actual.sha256 ? { actualSha256: actual.sha256 } : {}),
    ...(trackPointCount !== undefined ? { trackPointCount } : {}),
  };
  verifyOfflineArtifactBytes(check);
}

export async function DownloadRouteOfflineUseCase(route: RouteModel, ports: DownloadRouteOfflinePorts, options: DownloadRouteOfflineOptions = {}): Promise<OfflineRoute> {
  if (route.status !== "published") throw new Error("Solo se pueden descargar rutas publicadas.");
  if (!route.artifacts) {
    throw new Error("La ruta publicada no tiene artefactos GPX y PMTiles.");
  }
  const artifacts = ValidateRoutePublicationUseCase(route.id, route.artifacts);
  const onStage = options.onStage ?? (() => {});
  const onProgress = options.onProgress ?? (() => {});
  const reportArtifactProgress = (
    stage: OfflineDownloadStage,
    fallbackExpectedBytes: number,
  ): DownloadArtifactProgressCallback => (progress) => {
    const bytesExpected =
      typeof progress.bytesExpected === "number" && progress.bytesExpected > 0
        ? progress.bytesExpected
        : fallbackExpectedBytes > 0
          ? fallbackExpectedBytes
          : undefined;
    const bytesWritten = progress.bytesWritten;
    const progressPercent =
      progress.progressPercent !== undefined
        ? progress.progressPercent
        : bytesWritten !== undefined
          ? computeDownloadProgressPercent(bytesWritten, bytesExpected)
          : undefined;
    onProgress({
      stage,
      ...(bytesWritten !== undefined ? { bytesWritten } : {}),
      ...(bytesExpected !== undefined ? { bytesExpected } : {}),
      ...(progressPercent !== undefined ? { progressPercent } : {}),
      ...(progress.resumed ? { resumed: true } : {}),
    });
  };
  const downloadedAt = options.downloadedAt ?? Date.now();
  const generation = `${downloadedAt.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const temporary: string[] = [];
  let gpx: DownloadedOfflineArtifact | undefined;
  let pmtiles: DownloadedOfflineArtifact | undefined;
  try {
    onStage("map");
    onProgress({
      stage: "map",
      bytesWritten: 0,
      bytesExpected: artifacts.pmtiles.byteSize,
      progressPercent: 0,
    });
    pmtiles = await ports.downloadArtifact(
      route.id,
      "pmtiles",
      artifacts.pmtiles,
      generation,
      reportArtifactProgress("map", artifacts.pmtiles.byteSize),
    );
    temporary.push(pmtiles.tempPath);
    verifyArtifact("pmtiles", artifacts.pmtiles, pmtiles);
    onStage("trail");
    onProgress({
      stage: "trail",
      bytesWritten: 0,
      bytesExpected: artifacts.gpx.byteSize,
      progressPercent: 0,
    });
    gpx = await ports.downloadArtifact(
      route.id,
      "gpx",
      artifacts.gpx,
      generation,
      reportArtifactProgress("trail", artifacts.gpx.byteSize),
    );
    temporary.push(gpx.tempPath);
    const trackPoints = await gpx.readTrackPoints?.();
    verifyArtifact("gpx", artifacts.gpx, gpx, trackPoints?.length);
    if (!trackPoints) {
      throw new Error("El GPX descargado no contiene una traza válida de al menos dos puntos.");
    }
    onStage("info");
    onProgress({
      stage: "info",
      progressPercent: 100,
    });
    const estimate = estimateRouteOfflineSize(route);
    const routeWithTrack = { ...route, waypoints: trackPoints };
    const record: OfflineRoute = OfflineRouteSchema.parse({
      manifestVersion: 2, artifactVersion: artifacts.version, routeId: route.id, ...buildBasicOfflineInfo(routeWithTrack),
      map: buildMapSnapshot(routeWithTrack), trail: trackPoints, checkpoints: route.checkpoints, photoUrls: route.photos,
      gpxPath: gpx.finalPath, pmtilesPath: pmtiles.finalPath, gpxBytes: gpx.byteSize, pmtilesBytes: pmtiles.byteSize,
      ...(gpx.sha256 ? { gpxSha256: gpx.sha256 } : {}), ...(pmtiles.sha256 ? { pmtilesSha256: pmtiles.sha256 } : {}),
      estimatedSizeMB: toMB(estimate.totalBytes), downloadedAt,
    });
    await ports.finalize(route.id, record, { gpx, pmtiles });
    return record;
  } catch (cause: unknown) {
    // Ante un corte de red los temporales verificados se conservan para
    // reanudar por artefacto; ante corrupción se limpian para reintentar limpio.
    if (!isResumableDownloadError(cause)) {
      await Promise.allSettled(temporary.map((path) => ports.cleanupArtifact(path)));
    }
    throw cause;
  }
}

export const DOWNLOAD_STAGE_LABELS: Record<OfflineDownloadStage, string> = {
  map: "Descargando paquete de mapa…", trail: "Descargando GPX y preparando trazado…", info: "Guardando manifiesto offline…",
};
export { DOWNLOAD_STAGES };
