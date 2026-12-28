import { useEffect, useState } from "react";
import { isUsableOfflineBasemap } from "../../../core/domain/offline";
import { getBundledPmtilesCachedPath } from "../../../infrastructure/map/bundledPmtiles";
import { tileCacheDB } from "../../../infrastructure/persistence/tileCacheDB";

interface LocalMap {
  id: string;
  path: string;
  bundled: boolean;
}

/** Resolve the same device map for preparation, recording, results and history. */
export function useActivityMap(routeId?: string) {
  const [map, setMap] = useState<LocalMap>();
  const [revision, update] = useState(0);
  useEffect(() => {
    setMap(undefined);
    if (!routeId || routeId.startsWith("free-")) return;
    let active = true;
    void (async () => {
      const pack = await tileCacheDB.get(routeId).catch(() => null);
      const downloaded = pack && isUsableOfflineBasemap(pack) && pack.pmtilesPath;
      const path = downloaded || await getBundledPmtilesCachedPath(routeId).catch(() => null);
      if (active && path) setMap({ id: routeId, path, bundled: !downloaded });
    })();
    return () => { active = false; };
  }, [routeId, revision]);
  return {
    map: map?.id === routeId ? map : undefined,
    refresh: () => update((v) => v + 1),
  };
}
