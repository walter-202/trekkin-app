/**
 * Binary offline bundle repository. AsyncStorage contains only the v2 manifest;
 * GPX and PMTiles remain files so large packs never enter JSON storage.
 */
import { getDownloadURL, ref } from "firebase/storage";
import * as LegacyFileSystem from "expo-file-system/legacy";
import { File } from "expo-file-system";
import { storage } from "../firebase/config";
import { appStorage } from "./storage";
import type { Coordinates, RouteArtifactKind, RouteArtifactMetadata, RouteModel } from "../../core/domain/types";
import type { OfflineRoute } from "../../core/domain/offline";
import { computeDownloadProgressPercent, isResumableDownloadError, verifyOfflineArtifactBytes } from "../../core/domain/offline";
import type { DownloadArtifactProgressCallback, DownloadedOfflineArtifact } from "../../core/application/offline/DownloadRouteOffline.usecase";
import { decodePolyline6 } from "../../core/domain/routePreview";
import { parseGPX, buildGPX11 } from "../../core/domain/trackFormats";
import { routeDetailCache } from "./routeDetailCache";
import { routeService } from "../database/routeService";
import { sha256File } from "./sha256File";
import { ResolvePmtilesDownloadUrlUseCase } from "../../core/application/offline/ResolvePmtilesDownloadUrl.usecase";
import { getBundledPmtilesCachedPath } from "../map/bundledPmtiles";

function pmtilesCdnBase(): string | null {
  const base = process.env.EXPO_PUBLIC_PMTILES_CDN_BASE?.trim();
  return base || null;
}

function allowsApproximatePmtilesSize(
  routeId: string,
  kind: RouteArtifactKind,
  metadata: RouteArtifactMetadata,
): boolean {
  if (kind !== "pmtiles" || metadata.sha256) return false;
  return (
    ResolvePmtilesDownloadUrlUseCase(routeId, metadata, {
      cdnBase: pmtilesCdnBase(),
    }) !== null
  );
}

function resolveFallbackGpxPoints(route: RouteModel): Coordinates[] {
  if (Array.isArray(route.waypoints) && route.waypoints.length >= 2) {
    return route.waypoints;
  }
  if (route.preview?.polyline) {
    try {
      const decoded = decodePolyline6(route.preview.polyline);
      if (decoded.length >= 2) return decoded;
    } catch {
      throw new Error(
        "No se pudo reconstruir el trazado de la ruta porque la vista previa está dañada.",
      );
    }
  }
  throw new Error(
    "No se pudo descargar el GPX ni reconstruir el trazado porque la ruta no tiene geometría válida.",
  );
}

const OFFLINE_ROUTE_PREFIX = "trekkin_offline_route";
const INDEX_KEY = "trekkin_offline_routes_index";
const safeId = (id: string): string => id.replace(/[^a-zA-Z0-9_-]/g, "_");
const finalKey = (id: string) => `${OFFLINE_ROUTE_PREFIX}_${id}`;
const root = (): string => {
  const base = LegacyFileSystem.documentDirectory ?? LegacyFileSystem.cacheDirectory;
  if (!base) {
    throw new Error(
      "El almacenamiento offline de archivos no está disponible en web. Usa la app móvil (iOS o Android).",
    );
  }
  return `${base}trekkin/offline/routes/`;
};
const routeDirectory = (id: string): string => `${root()}${safeId(id)}/`;
const filePath = (id: string, name: string): string => `${routeDirectory(id)}${name}`;
const tempPath = (id: string, kind: RouteArtifactKind): string => filePath(id, `${kind}.download`);
const resumePath = (id: string, kind: RouteArtifactKind): string => filePath(id, `${kind}.resume.json`);
const finalPath = (id: string, kind: RouteArtifactKind, generation: string): string =>
  filePath(id, `generations/${generation}/${kind === "gpx" ? "route.gpx" : "basemap.pmtiles"}`);

interface ArtifactResumeSnapshot {
  version: 1;
  artifactVersion: number;
  expectedByteSize: number;
  expectedSha256?: string;
  url: string;
  pauseState: LegacyFileSystem.DownloadPauseState;
  bytesWritten: number;
  bytesExpected?: number;
  updatedAt: number;
}

interface ActiveDownloadEntry {
  resumable: LegacyFileSystem.DownloadResumable;
  routeId: string;
  kind: RouteArtifactKind;
  artifactVersion: number;
  expectedByteSize: number;
  expectedSha256?: string;
  url: string;
  bytesWritten: number;
  bytesExpected?: number;
  pausedByUser: boolean;
  canceledByUser: boolean;
}

const activeDownloads = new Map<string, ActiveDownloadEntry>();
const PAUSED_ERROR_MESSAGE = "Descarga pausada por el usuario.";
const CANCELED_ERROR_MESSAGE = "Descarga cancelada por el usuario.";
const PROGRESS_THROTTLE_MS = 120;

function isUserPausedOrCanceled(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message === PAUSED_ERROR_MESSAGE || message === CANCELED_ERROR_MESSAGE;
}

async function readResumeSnapshot(
  routeId: string,
  kind: RouteArtifactKind,
  metadata: RouteArtifactMetadata,
): Promise<ArtifactResumeSnapshot | null> {
  const sidecar = resumePath(routeId, kind);
  const part = tempPath(routeId, kind);
  try {
    const raw = await LegacyFileSystem.readAsStringAsync(sidecar);
    const parsed = parseJson<ArtifactResumeSnapshot>(raw);
    const partExists = await hasFile(part);
    if (
      !parsed ||
      parsed.version !== 1 ||
      !parsed.pauseState?.url ||
      !parsed.pauseState?.fileUri ||
      parsed.artifactVersion !== metadata.version ||
      parsed.expectedByteSize !== metadata.byteSize ||
      (parsed.expectedSha256 ?? undefined) !== (metadata.sha256 ?? undefined) ||
      !partExists
    ) {
      await removeFile(sidecar);
      return null;
    }
    return parsed;
  } catch {
    await removeFile(sidecar);
    return null;
  }
}

async function writeResumeSnapshot(
  routeId: string,
  kind: RouteArtifactKind,
  snapshot: ArtifactResumeSnapshot,
): Promise<void> {
  await LegacyFileSystem.writeAsStringAsync(
    resumePath(routeId, kind),
    JSON.stringify(snapshot),
    { encoding: LegacyFileSystem.EncodingType.UTF8 },
  );
}

/**
 * HU-04 (BK-010/014) — Descarga con `createDownloadResumable` y progreso por
 * bytes. Persiste `.resume.json` junto a `.download` ante pausa o corte de red
 * para continuar con `resumeAsync()` (HTTP Range cuando el servidor lo soporta).
 */
async function downloadWithResumable(
  routeId: string,
  kind: RouteArtifactKind,
  metadata: RouteArtifactMetadata,
  url: string,
  part: string,
  onProgress?: DownloadArtifactProgressCallback,
  allowResume = true,
): Promise<void> {
  const snapshot = allowResume ? await readResumeSnapshot(routeId, kind, metadata) : null;
  const fallbackExpected = metadata.byteSize > 0 ? metadata.byteSize : undefined;
  let lastEmitAt = 0;
  let lastPercent: number | null = null;
  let entryRef: ActiveDownloadEntry | null = null;

  const emitProgress = (
    written: number,
    expectedRaw: number,
    resumed: boolean,
    force = false,
  ): void => {
    const expected = expectedRaw > 0 ? expectedRaw : (fallbackExpected ?? 0);
    const pct = computeDownloadProgressPercent(written, expected > 0 ? expected : undefined);
    const now = Date.now();
    if (
      !force &&
      pct !== 100 &&
      pct === lastPercent &&
      now - lastEmitAt < PROGRESS_THROTTLE_MS
    ) {
      return;
    }
    lastEmitAt = now;
    lastPercent = pct;
    onProgress?.({
      bytesWritten: written,
      ...(expected > 0 ? { bytesExpected: expected } : {}),
      progressPercent: pct,
      ...(resumed ? { resumed: true } : {}),
    });
  };

  if (snapshot) {
    emitProgress(snapshot.bytesWritten, snapshot.bytesExpected ?? 0, true, true);
  }

  const resumable = LegacyFileSystem.createDownloadResumable(
    snapshot ? snapshot.pauseState.url : url,
    part,
    snapshot?.pauseState.options ?? { md5: false },
    (data) => {
      if (entryRef) {
        entryRef.bytesWritten = data.totalBytesWritten;
        if (data.totalBytesExpectedToWrite > 0) {
          entryRef.bytesExpected = data.totalBytesExpectedToWrite;
        }
      }
      emitProgress(
        data.totalBytesWritten,
        data.totalBytesExpectedToWrite,
        Boolean(snapshot),
      );
    },
    snapshot?.pauseState.resumeData,
  );

  const entry: ActiveDownloadEntry = {
    resumable,
    routeId,
    kind,
    artifactVersion: metadata.version,
    expectedByteSize: metadata.byteSize,
    ...(metadata.sha256 ? { expectedSha256: metadata.sha256 } : {}),
    url: snapshot ? snapshot.pauseState.url : url,
    bytesWritten: snapshot?.bytesWritten ?? 0,
    ...(snapshot?.bytesExpected ? { bytesExpected: snapshot.bytesExpected } : {}),
    pausedByUser: false,
    canceledByUser: false,
  };
  entryRef = entry;
  activeDownloads.set(routeId, entry);

  try {
    const result = snapshot
      ? await resumable.resumeAsync()
      : await resumable.downloadAsync();

    if (entry.pausedByUser) {
      throw new Error(PAUSED_ERROR_MESSAGE);
    }
    if (entry.canceledByUser) {
      await Promise.allSettled([removeFile(part), removeFile(resumePath(routeId, kind))]);
      throw new Error(CANCELED_ERROR_MESSAGE);
    }
    if (!result) {
      throw new Error("La descarga se interrumpió por un corte de red.");
    }
    if (result.status < 200 || result.status >= 300) {
      await removeFile(resumePath(routeId, kind));
      if (snapshot) {
        await removeFile(part);
        activeDownloads.delete(routeId);
        await downloadWithResumable(routeId, kind, metadata, url, part, onProgress, false);
        return;
      }
      throw new Error(`Error HTTP ${result.status} al descargar ${kind}.`);
    }
    await removeFile(resumePath(routeId, kind));
    const finalSize = (await LegacyFileSystem.getInfoAsync(part));
    if (finalSize.exists && finalSize.size > 0) {
      emitProgress(finalSize.size, entry.bytesExpected ?? finalSize.size, Boolean(snapshot), true);
    }
  } catch (err) {
    if (entry.pausedByUser || isUserPausedOrCanceled(err)) {
      throw err;
    }
    if (entry.canceledByUser) {
      await Promise.allSettled([removeFile(part), removeFile(resumePath(routeId, kind))]);
      throw new Error(CANCELED_ERROR_MESSAGE);
    }
    if (isResumableDownloadError(err)) {
      try {
        const savable = resumable.savable();
        if (savable.resumeData) {
          await writeResumeSnapshot(routeId, kind, {
            version: 1,
            artifactVersion: metadata.version,
            expectedByteSize: metadata.byteSize,
            ...(metadata.sha256 ? { expectedSha256: metadata.sha256 } : {}),
            url: entry.url,
            pauseState: savable,
            bytesWritten: entry.bytesWritten,
            ...(entry.bytesExpected ? { bytesExpected: entry.bytesExpected } : {}),
            updatedAt: Date.now(),
          });
        }
      } catch {
        /* keep partial file if snapshot persistence fails */
      }
      throw err;
    }
    // Snapshot corrupto/incompatible al reanudar → limpiar y reintentar limpio una vez.
    await removeFile(resumePath(routeId, kind));
    if (snapshot) {
      await removeFile(part);
      activeDownloads.delete(routeId);
      await downloadWithResumable(routeId, kind, metadata, url, part, onProgress, false);
      return;
    }
    throw err;
  } finally {
    if (activeDownloads.get(routeId) === entry) {
      activeDownloads.delete(routeId);
    }
  }
}

async function readIndex(): Promise<string[]> {
  const raw = await appStorage.getItem(INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch { return []; }
}
async function writeIndex(ids: string[]): Promise<void> { await appStorage.setItem(INDEX_KEY, JSON.stringify(ids)); }
function parseJson<T>(raw: string | null): T | null { if (!raw) return null; try { return JSON.parse(raw) as T; } catch { return null; } }

async function ensureDirectory(id: string): Promise<void> {
  await LegacyFileSystem.makeDirectoryAsync(routeDirectory(id), { intermediates: true });
}
async function ensureGenerationDirectory(routeId: string, generation: string): Promise<void> {
  await LegacyFileSystem.makeDirectoryAsync(filePath(routeId, `generations/${generation}/`), { intermediates: true });
}
async function removeFile(path: string): Promise<void> {
  try {
    const info = await LegacyFileSystem.getInfoAsync(path);
    if (info.exists) await LegacyFileSystem.deleteAsync(path, { idempotent: true });
  } catch { /* cleanup is best effort after a failed download */ }
}
async function hasFile(path: string): Promise<boolean> {
  try {
    const info = await LegacyFileSystem.getInfoAsync(path);
    return info.exists && (info.size ?? 0) > 0;
  } catch { return false; }
}
function headerBytes(path: string): Uint8Array {
  const file = new File(path);
  const handle = file.open();
  try { return handle.readBytesSync(8); } finally { handle.close(); }
}

function headerPrefixOf(bytes: Uint8Array): string {
  return String.fromCharCode(...bytes.slice(0, 8));
}

/**
 * HU-04 — Reutiliza un temporal verificado de un intento previo (reanudación
 * por artefacto). Solo se acepta si tamaño, SHA-256, cabecera y (GPX) traza
 * coinciden con lo publicado; cualquier duda → null y descarga fresca.
 */
async function peekVerifiedTemp(
  routeId: string,
  kind: RouteArtifactKind,
  metadata: RouteArtifactMetadata,
  generation: string,
): Promise<DownloadedOfflineArtifact | null> {
  try {
    const part = tempPath(routeId, kind);
    const info = await LegacyFileSystem.getInfoAsync(part);
    if (!info.exists || (info.size ?? 0) <= 0) return null;
    const header = headerPrefixOf(headerBytes(part));
    let trackPointCount: number | undefined;
    if (kind === "gpx") {
      const points = parseGPX(await LegacyFileSystem.readAsStringAsync(part)).points;
      trackPointCount = points.length;
    }
    const allowApproximateSize = allowsApproximatePmtilesSize(routeId, kind, metadata);
    const staged: DownloadedOfflineArtifact = {
      tempPath: part,
      finalPath: finalPath(routeId, kind, generation),
      byteSize: info.size ?? 0,
      headerBytes: header,
      ...(allowApproximateSize ? { allowApproximateSize: true } : {}),
      ...(metadata.sha256 ? { sha256: sha256File(part) } : {}),
      ...(kind === "gpx"
        ? {
            readTrackPoints: async () =>
              parseGPX(await LegacyFileSystem.readAsStringAsync(part)).points,
          }
        : {}),
    };
    verifyOfflineArtifactBytes({
      kind,
      expectedByteSize: metadata.byteSize,
      ...(metadata.sha256 ? { expectedSha256: metadata.sha256 } : {}),
      actualByteSize: staged.byteSize,
      ...(staged.sha256 ? { actualSha256: staged.sha256 } : {}),
      headerPrefix: header,
      ...(trackPointCount !== undefined ? { trackPointCount } : {}),
      allowApproximateSize,
    });
    return staged;
  } catch {
    return null;
  }
}

export const tileCacheDB = {
  /**
   * HU-04 (BK-010) — Pausa una descarga activa y persiste su snapshot
   * `DownloadPauseState` en `.resume.json` para reanudación posterior.
   */
  async pauseActiveDownload(routeId: string): Promise<boolean> {
    const entry = activeDownloads.get(routeId);
    if (!entry) return false;
    entry.pausedByUser = true;
    try {
      const pauseState = await entry.resumable.pauseAsync();
      await writeResumeSnapshot(entry.routeId, entry.kind, {
        version: 1,
        artifactVersion: entry.artifactVersion,
        expectedByteSize: entry.expectedByteSize,
        ...(entry.expectedSha256 ? { expectedSha256: entry.expectedSha256 } : {}),
        url: entry.url,
        pauseState,
        bytesWritten: entry.bytesWritten,
        ...(entry.bytesExpected ? { bytesExpected: entry.bytesExpected } : {}),
        updatedAt: Date.now(),
      });
      return true;
    } catch {
      return false;
    }
  },

  /**
   * HU-04 (BK-010) — Cancela una descarga activa y limpia parciales + snapshots.
   */
  async cancelActiveDownload(routeId: string): Promise<void> {
    const entry = activeDownloads.get(routeId);
    if (entry) {
      entry.canceledByUser = true;
      try {
        await entry.resumable.cancelAsync();
      } catch {
        /* best effort cancel */
      }
      activeDownloads.delete(routeId);
    }
    if (!(LegacyFileSystem.documentDirectory ?? LegacyFileSystem.cacheDirectory)) {
      return;
    }
    await Promise.allSettled([
      removeFile(tempPath(routeId, "pmtiles")),
      removeFile(tempPath(routeId, "gpx")),
      removeFile(resumePath(routeId, "pmtiles")),
      removeFile(resumePath(routeId, "gpx")),
    ]);
  },

  // Reanudación dual: (1) temporales completos verificados (peekVerifiedTemp)
  // y (2) reanudación parcial con createDownloadResumable + `.resume.json`.
  async downloadArtifact(
    routeId: string,
    kind: RouteArtifactKind,
    metadata: RouteArtifactMetadata,
    generation = "current",
    onProgress?: DownloadArtifactProgressCallback,
  ): Promise<DownloadedOfflineArtifact> {
    await ensureDirectory(routeId);
    const part = tempPath(routeId, kind);
    // Reanudar: un temporal verificado de un intento previo evita re-descargar.
    const resumed = await peekVerifiedTemp(routeId, kind, metadata, generation);
    if (resumed) {
      await removeFile(resumePath(routeId, kind));
      onProgress?.({
        bytesWritten: resumed.byteSize,
        bytesExpected: resumed.byteSize,
        progressPercent: 100,
        resumed: true,
      });
      return resumed;
    }
    const existingSnapshot = await readResumeSnapshot(routeId, kind, metadata);
    if (!existingSnapshot) {
      await removeFile(part);
    }
    try {
      let downloadedFromRemote = false;
      let downloadedFromCdn = false;
      let isBundledCopy = false;
      let lastResumableNetworkError: unknown = null;

      if (kind === "pmtiles") {
        const bundled = await getBundledPmtilesCachedPath(routeId);
        if (bundled) {
          try {
            await LegacyFileSystem.copyAsync({ from: bundled, to: part });
            const info = await LegacyFileSystem.getInfoAsync(part);
            if (info.exists && (info.size ?? 0) > 0) {
              downloadedFromRemote = true;
              isBundledCopy = true;
              await removeFile(resumePath(routeId, kind));
              onProgress?.({
                bytesWritten: info.size,
                bytesExpected: info.size,
                progressPercent: 100,
              });
            }
          } catch {
            downloadedFromRemote = false;
          }
        }
      }

      const protomapsUrl =
        !downloadedFromRemote && kind === "pmtiles"
          ? ResolvePmtilesDownloadUrlUseCase(routeId, metadata, {
              cdnBase: pmtilesCdnBase(),
            })
          : !downloadedFromRemote
            ? metadata.downloadUrl?.trim() || null
            : null;

      if (!downloadedFromRemote && protomapsUrl?.startsWith("https://")) {
        try {
          await downloadWithResumable(routeId, kind, metadata, protomapsUrl, part, onProgress);
          const info = await LegacyFileSystem.getInfoAsync(part);
          if (info.exists && (info.size ?? 0) > 0) {
            downloadedFromRemote = true;
            downloadedFromCdn = kind === "pmtiles";
          }
        } catch (err) {
          if (isUserPausedOrCanceled(err)) throw err;
          if (isResumableDownloadError(err)) lastResumableNetworkError = err;
          downloadedFromRemote = false;
        }
      }

      if (!downloadedFromRemote) {
        try {
          const url = await getDownloadURL(ref(storage, metadata.storagePath));
          await downloadWithResumable(routeId, kind, metadata, url, part, onProgress);
          const info = await LegacyFileSystem.getInfoAsync(part);
          if (info.exists && (info.size ?? 0) > 0) {
            downloadedFromRemote = true;
          }
        } catch (err) {
          if (isUserPausedOrCanceled(err)) throw err;
          if (isResumableDownloadError(err)) lastResumableNetworkError = err;
          downloadedFromRemote = false;
        }
      }

      let isLocalFallback = false;
      if (!downloadedFromRemote) {
        if (kind === "pmtiles" && lastResumableNetworkError) {
          throw lastResumableNetworkError;
        }
        isLocalFallback = true;
        if (kind === "gpx") {
          const cached = await routeDetailCache.get(routeId);
          const route = cached ?? (await routeService.getRouteById(routeId));
          if (!route) {
            throw new Error("No se pudo obtener la información de la ruta para generar el archivo GPX.");
          }
          const gpxPoints = resolveFallbackGpxPoints(route);
          const gpxXml = buildGPX11({
            name: route.title,
            description: route.description,
            points: gpxPoints,
            waypoints: Array.isArray(route.checkpoints) ? route.checkpoints : [],
          });
          await LegacyFileSystem.writeAsStringAsync(part, gpxXml, {
            encoding: LegacyFileSystem.EncodingType.UTF8,
          });
          const fallbackInfo = await LegacyFileSystem.getInfoAsync(part);
          if (fallbackInfo.exists && fallbackInfo.size > 0) {
            onProgress?.({
              bytesWritten: fallbackInfo.size,
              bytesExpected: fallbackInfo.size,
              progressPercent: 100,
            });
          }
        } else if (kind === "pmtiles") {
          throw new Error(
            "No se pudo descargar el mapa offline desde el servidor. Verifica tu conexión o que la ruta tenga un paquete PMTiles publicado.",
          );
        }
      }

      const info = await LegacyFileSystem.getInfoAsync(part);
      if (!info.exists || !info.size) throw new Error(`El archivo ${kind} no está disponible o quedó vacío.`);
      const allowApproximateSize =
        downloadedFromCdn && allowsApproximatePmtilesSize(routeId, kind, metadata);
      return {
        tempPath: part,
        finalPath: finalPath(routeId, kind, generation),
        byteSize: info.size,
        headerBytes: headerBytes(part),
        isLocalFallback,
        ...(isBundledCopy ? { isBundledCopy: true } : {}),
        ...(allowApproximateSize ? { allowApproximateSize: true } : {}),
        ...(metadata.sha256 && !isLocalFallback && !isBundledCopy ? { sha256: sha256File(part) } : {}),
        ...(kind === "gpx" ? {
          readTrackPoints: async () => parseGPX(await LegacyFileSystem.readAsStringAsync(part)).points,
        } : {}),
      };
    } catch (error) {
      // Ante pausa o corte de red se conservan `.download` + `.resume.json`;
      // ante cancelación o corrupción se eliminan para reintentar limpio.
      if (!isResumableDownloadError(error)) {
        await Promise.allSettled([removeFile(part), removeFile(resumePath(routeId, kind))]);
      }
      throw error;
    }
  },

  async cleanupArtifact(path: string): Promise<void> { await removeFile(path); },

  /**
   * HU-04 — Elimina el paquete offline local (directorio de archivos + manifiesto
   * e índice en AsyncStorage). En web lanza error explícito sin construir rutas "null...".
   */
  async deletePack(routeId: string): Promise<void> {
    if (activeDownloads.has(routeId)) {
      await this.cancelActiveDownload(routeId);
    }
    const dir = routeDirectory(routeId);
    const previous = parseJson<OfflineRoute>(await appStorage.getItem(finalKey(routeId)));
    await LegacyFileSystem.deleteAsync(dir, { idempotent: true });
    if (previous && previous.manifestVersion === 2) {
      const extraRemovals: Promise<void>[] = [];
      if (!previous.gpxPath.startsWith(dir)) extraRemovals.push(removeFile(previous.gpxPath));
      if (!previous.pmtilesPath.startsWith(dir)) extraRemovals.push(removeFile(previous.pmtilesPath));
      if (extraRemovals.length > 0) await Promise.allSettled(extraRemovals);
    }
    await appStorage.removeItemStrict(finalKey(routeId));
    const index = await readIndex();
    const nextIndex = index.filter((id) => id !== routeId);
    if (nextIndex.length !== index.length) {
      await appStorage.setItemStrict(INDEX_KEY, JSON.stringify(nextIndex));
    }
  },

  /** HU-04 — Espacio libre del dispositivo para el gate previo a descargar. */
  async getFreeDiskBytes(): Promise<number | null> {
    try {
      const free = await LegacyFileSystem.getFreeDiskStorageAsync();
      return Number.isFinite(free) && free >= 0 ? free : null;
    } catch {
      return null;
    }
  },

  /**
   * Finalizes both files first; the manifest/index are committed only after
   * both moves succeed. New generations never overwrite the generation used
   * by the current manifest, so a failed replacement leaves the old bundle
   * readable and intact.
   */
  async finalize(routeId: string, record: OfflineRoute, files: { gpx: DownloadedOfflineArtifact; pmtiles: DownloadedOfflineArtifact }): Promise<void> {
    await ensureDirectory(routeId);
    const moved: string[] = [];
    const previousRaw = await appStorage.getItem(finalKey(routeId));
    const previousIndexRaw = await appStorage.getItem(INDEX_KEY);
    const previous = parseJson<OfflineRoute>(previousRaw);
    try {
      await ensureGenerationDirectory(
        routeId,
        record.pmtilesPath.split("/generations/")[1]?.split("/")[0] ?? "current",
      );
      await new File(files.gpx.tempPath).move(new File(record.gpxPath), { overwrite: false });
      moved.push(record.gpxPath);
      await new File(files.pmtiles.tempPath).move(new File(record.pmtilesPath), { overwrite: false });
      moved.push(record.pmtilesPath);
      await appStorage.setItemStrict(finalKey(routeId), JSON.stringify(record));
      const index = await readIndex();
      await appStorage.setItemStrict(INDEX_KEY, JSON.stringify(index.includes(routeId) ? index : [...index, routeId]));
    } catch (error) {
      await Promise.allSettled([
        ...moved.map((path) => removeFile(path)),
        removeFile(files.gpx.tempPath),
        removeFile(files.pmtiles.tempPath),
        previousRaw == null ? appStorage.removeItemStrict(finalKey(routeId)) : appStorage.setItemStrict(finalKey(routeId), previousRaw),
        previousIndexRaw == null ? appStorage.removeItemStrict(INDEX_KEY) : appStorage.setItemStrict(INDEX_KEY, previousIndexRaw),
      ]);
      throw error;
    }
    // Only after the new manifest is durable may old generation files go.
    if (previous && previous.manifestVersion === 2) {
      await Promise.all([removeFile(previous.gpxPath), removeFile(previous.pmtilesPath)]);
    }
  },

  async list(): Promise<OfflineRoute[]> {
    const index = await readIndex();
    const entries = await Promise.all(index.map(async (id) => ({ id, raw: await appStorage.getItem(finalKey(id)) })));
    const records: OfflineRoute[] = [];
    const alive: string[] = [];
    for (const { id, raw } of entries) {
      const record = parseJson<OfflineRoute>(raw);
      if (record?.manifestVersion === 2 && await hasFile(record.gpxPath) && await hasFile(record.pmtilesPath)) {
        records.push(record); alive.push(id);
      }
    }
    if (alive.length !== index.length) await writeIndex(alive);
    return records.sort((a, b) => b.downloadedAt - a.downloadedAt);
  },

  async get(routeId: string): Promise<OfflineRoute | null> {
    const record = parseJson<OfflineRoute>(await appStorage.getItem(finalKey(routeId)));
    if (!record || record.manifestVersion !== 2) return null;
    if (!(await hasFile(record.gpxPath)) || !(await hasFile(record.pmtilesPath))) return null;
    return record;
  },
  async isDownloaded(routeId: string): Promise<boolean> {
    const record = await this.get(routeId);
    return record?.manifestVersion === 2;
  },
};
