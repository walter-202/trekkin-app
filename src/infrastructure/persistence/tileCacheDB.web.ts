import { getDownloadURL, ref } from "firebase/storage";
import { storage } from "../firebase/config";
import { offlineFiles, supportsOfflineFiles } from "./offlineFiles.web";
import type {
  RouteArtifactKind,
  RouteArtifactMetadata,
} from "../../core/domain/types";
import {
  computeDownloadProgressPercent,
  isResumableDownloadError,
} from "../../core/domain/offline";
import { parseGPX } from "../../core/domain/trackFormats";
import { ResolvePmtilesDownloadUrlUseCase } from "../../core/application/offline/ResolvePmtilesDownloadUrl.usecase";
import type {
  DownloadArtifactProgressCallback,
  DownloadedOfflineArtifact,
  DownloadRouteOfflinePorts,
} from "../../core/application/offline/DownloadRouteOffline.usecase";

export { supportsOfflineFiles };
interface ActiveDownload {
  controller: AbortController;
  settled: Promise<void>;
}
const active = new Map<string, ActiveDownload>();

async function stopTransfer(id: string, reason: "cancel" | "pause") {
  const transfer = active.get(id);
  if (!transfer) return;
  transfer.controller.abort(reason);
  // Reanudar must see the latest partial bytes, even on a rapid second tap.
  await transfer.settled;
}

// Keep the exact Blob handed to the validator, even when another tab replaces the temporary files.
const downloaded = new WeakMap<DownloadedOfflineArtifact, Blob>();
export const canCheckOfflineUpdates = () => navigator.onLine !== false;

async function fetchFile(
  url: string,
  previous: Blob | undefined,
  signal: AbortSignal,
  metadata: RouteArtifactMetadata,
  onProgress?: DownloadArtifactProgressCallback,
): Promise<Blob> {
  const start = previous?.size ?? 0;
  const response = await fetch(url, {
    signal,
    headers: start ? { Range: "bytes=" + start + "-" } : {},
  });
  if (response.status === 416 && start)
    return fetchFile(url, undefined, signal, metadata, onProgress);
  if (!response.ok)
    throw new Error("No se pudo descargar el archivo publicado.");
  const resumed = response.status === 206 && start > 0;
  const contentRange = response.headers.get("content-range");
  const size = Number(response.headers.get("content-length"));
  // Firebase Storage can return 206 without exposing Content-Range through CORS.
  // In that case only append if the final payload is verified against the published SHA.
  const validRange = contentRange
    ? contentRange.startsWith("bytes " + start + "-")
    : !!metadata.sha256 && (!size || size + start === metadata.byteSize);
  if (response.status === 206 && (!resumed || !validRange)) {
    await response.body?.cancel();
    if (start) return fetchFile(url, undefined, signal, metadata, onProgress);
    throw new Error("El servidor no envió el archivo completo.");
  }
  if (!response.body) throw new Error("El servidor no envió el archivo.");
  const reader = response.body.getReader();
  const chunks: BlobPart[] = resumed && previous ? [previous] : [];
  let written = resumed ? start : 0;
  const expected = size > 0 ? written + size : undefined;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      chunks.push(chunk.value as Uint8Array<ArrayBuffer>);
      written += chunk.value.byteLength;
      onProgress?.({
        bytesWritten: written,
        bytesExpected: expected,
        resumed,
        progressPercent: computeDownloadProgressPercent(written, expected),
      });
    }
    return new Blob(chunks);
  } catch (error) {
    if (written > 0 && (signal.aborted || isResumableDownloadError(error))) {
      throw new PartialTransfer(new Blob(chunks));
    }
    throw error;
  } finally {
    reader.releaseLock();
  }
}

class PartialTransfer extends Error {
  constructor(readonly data: Blob) {
    super("Descarga pausada.");
  }
}

async function downloadArtifact(
  routeId: string,
  kind: RouteArtifactKind,
  metadata: RouteArtifactMetadata,
  generation = "current",
  onProgress?: DownloadArtifactProgressCallback,
): Promise<DownloadedOfflineArtifact> {
  const controller = new AbortController();
  const { signal } = controller;
  const path = routeId + "/" + kind;
  const revision = JSON.stringify([
    metadata.version,
    metadata.storagePath,
    metadata.sha256,
    metadata.byteSize,
  ]);
  if (active.has(routeId)) throw new Error("La descarga sigue en curso.");
  let release: () => void;
  const settled = new Promise<void>((resolve) => {
    release = resolve;
  });
  active.set(routeId, { controller, settled });
  try {
    const saved = await offlineFiles.part(path);
    const previous = saved?.revision === revision ? saved : undefined;
    const direct =
      kind === "pmtiles"
        ? ResolvePmtilesDownloadUrlUseCase(routeId, metadata, {
            cdnBase: process.env.EXPO_PUBLIC_PMTILES_CDN_BASE,
          })
        : metadata.downloadUrl;
    let data: Blob;
    if (previous?.complete) {
      data = previous.data;
    } else {
      const url =
        direct || (await getDownloadURL(ref(storage, metadata.storagePath)));
      data = await fetchFile(url, previous?.data, signal, metadata, onProgress);
      signal.throwIfAborted();
      await offlineFiles.save(path, { revision, data, complete: true });
    }
    const headerBytes = new Uint8Array(await data.slice(0, 16).arrayBuffer());
    const sha256 = metadata.sha256
      ? Array.from(
          new Uint8Array(
            await crypto.subtle.digest("SHA-256", await data.arrayBuffer()),
          ),
          (byte) => byte.toString(16).padStart(2, "0"),
        ).join("")
      : undefined;
    signal.throwIfAborted();
    onProgress?.({
      bytesWritten: data.size,
      bytesExpected: data.size,
      progressPercent: 100,
    });
    const artifact: DownloadedOfflineArtifact = {
      tempPath: path,
      finalPath:
        "indexeddb://" +
        encodeURIComponent(routeId) +
        "/" +
        generation +
        "/route." +
        kind,
      byteSize: data.size,
      headerBytes,
      sha256,
      allowApproximateSize: kind === "pmtiles" && !!direct && !metadata.sha256,
      readTrackPoints:
        kind === "gpx"
          ? async () => parseGPX(await data.text()).points
          : undefined,
    };
    downloaded.set(artifact, data);
    return artifact;
  } catch (error) {
    if (signal.reason === "cancel") throw new Error("Descarga cancelada.");
    if (error instanceof PartialTransfer)
      await offlineFiles.save(path, {
        revision,
        data: error.data,
        complete: false,
      });
    if (signal.aborted) throw new Error("Descarga pausada.");
    if (!isResumableDownloadError(error)) await offlineFiles.remove(path);
    throw error;
  } finally {
    active.delete(routeId);
    release!();
  }
}

const finalize: DownloadRouteOfflinePorts["finalize"] = async (
  id,
  record,
  files,
) => {
  const gpx = downloaded.get(files.gpx);
  const pmtiles = downloaded.get(files.pmtiles);
  if (!gpx || !pmtiles)
    throw new Error("Falta un archivo del paquete. Repite la descarga.");
  await offlineFiles.commit(id, { record, gpx, pmtiles });
};

export const tileCacheDB = {
  downloadArtifact,
  finalize,
  cleanupArtifact: (path: string) => offlineFiles.remove(path),
  async pauseActiveDownload(id: string) {
    await stopTransfer(id, "pause");
  },
  async cancelActiveDownload(id: string) {
    await stopTransfer(id, "cancel");
    await Promise.all([
      offlineFiles.remove(id + "/pmtiles"),
      offlineFiles.remove(id + "/gpx"),
    ]);
  },
  async getFreeDiskBytes() {
    const estimate = await navigator.storage?.estimate?.().catch(() => null);
    return estimate?.quota != null && estimate.usage != null
      ? Math.max(0, estimate.quota - estimate.usage)
      : null;
  },
  async list() {
    if (!supportsOfflineFiles) return [];
    return (await offlineFiles.list())
      .map((pack) => pack.record)
      .sort((a, b) => b.downloadedAt - a.downloadedAt);
  },
  async get(id: string) {
    return supportsOfflineFiles
      ? ((await offlineFiles.get(id))?.record ?? null)
      : null;
  },
  async isDownloaded(id: string) {
    return !!(await offlineFiles.get(id));
  },
  async deletePack(id: string) {
    await stopTransfer(id, "cancel");
    await offlineFiles.commit(id);
  },
};
