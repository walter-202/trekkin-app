import { useEffect, useState } from "react";
import { isUsableOfflineBasemap } from "../../../core/domain/offline";
import { getBundledPmtilesCachedPath } from "../../../infrastructure/map/bundledPmtiles";
import { tileCacheDB } from "../../../infrastructure/persistence/tileCacheDB";

interface MapLookup {
  routeId: string;
  revision: number;
  map?: { path: string; bundled: boolean };
}

/** Resolve the same device map for preparation, recording, results and history. */
export function useActivityMap(routeId?: string) {
  const [result, setResult] = useState<MapLookup>();
  const [revision, update] = useState(0);
  const lookupId = routeId?.startsWith("free-") ? undefined : routeId;
  useEffect(() => {
    if (!lookupId) return;
    let active = true;
    void (async () => {
      const pack = await tileCacheDB.get(lookupId).catch(() => null);
      const downloaded = pack && isUsableOfflineBasemap(pack) && pack.pmtilesPath;
      const path = downloaded || await getBundledPmtilesCachedPath(lookupId).catch(() => null);
      if (active) setResult({
        routeId: lookupId,
        revision,
        map: path ? { path, bundled: !downloaded } : undefined,
      });
    })();
    return () => { active = false; };
  }, [lookupId, revision]);
  const resolved = result?.routeId === lookupId && result?.revision === revision;
  return {
    checking: !!lookupId && !resolved,
    map: resolved ? result?.map : undefined,
    refresh: () => update((v) => v + 1),
  };
}
