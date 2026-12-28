import type { OfflineRoute } from "../../core/domain/offline";

type PackPaths = Pick<OfflineRoute, "manifestVersion" | "routeId" | "gpxPath" | "pmtilesPath">;

/**
 * iOS may change the app's container UUID after an update. Resolve both files
 * against today's container, accepting only a matching pair in one generation.
 * Older v2 records stored the pair at the root of the route directory.
 */
export function resolveOfflinePackPaths<T extends PackPaths>(
  record: T | null,
  routeId: string,
  currentDirectory: string,
): T | null {
  if (record?.manifestVersion !== 2 || record.routeId !== routeId) return null;
  const { gpxPath, pmtilesPath } = record;
  if (typeof gpxPath !== "string" || !gpxPath.startsWith("file://")) return null;
  const pair = /\/trekkin\/offline\/routes\/([a-zA-Z0-9_-]+)\/(generations\/[a-zA-Z0-9_-]+\/)?route\.gpx$/.exec(gpxPath);
  if (
    !pair ||
    !currentDirectory.endsWith(`/trekkin/offline/routes/${pair[1]}/`) ||
    pmtilesPath !== gpxPath.slice(0, -"route.gpx".length) + "basemap.pmtiles"
  ) return null;

  const folder = currentDirectory + (pair[2] ?? "");
  return { ...record, gpxPath: folder + "route.gpx", pmtilesPath: folder + "basemap.pmtiles" };
}
