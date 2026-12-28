import { useEffect, useState } from "react";
import { GetRouteDetailWithCacheUseCase } from "../../../core/application/explore/GetRouteDetailWithCache.usecase";
import type { RouteModel } from "../../../core/domain/types";
import type { OfflineRoute } from "../../../core/domain/offline";
import { routeService } from "../../../infrastructure/database/routeService";
import { tileCacheDB } from "../../../infrastructure/persistence/tileCacheDB";
import { routeDetailCache } from "../../../infrastructure/persistence/routeDetailCache";

const ports = {
  getCached: (id: string) => routeDetailCache.get(id),
  getById: (id: string) => routeService.getRouteById(id),
  saveCached: (route: RouteModel) => routeDetailCache.save(route),
  removeCached: (id: string) => routeDetailCache.remove(id),
};

/** A local storage error must not hide the public route. */
export function useRouteDetail(routeId: string, initialRoute?: RouteModel) {
  const seed = initialRoute?.id === routeId ? initialRoute : null;
  const [version, setVersion] = useState(0);
  const [route, setRoute] = useState<RouteModel | null>(seed);
  const [record, setRecord] = useState<OfflineRoute | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    let active = true;
    setError("");
    setNotice("");
    setRoute((current) =>
      current?.id === routeId
        ? current
        : initialRoute?.id === routeId
          ? initialRoute
          : null,
    );
    setRecord(null);
    setStorageError(false);
    void GetRouteDetailWithCacheUseCase(
      routeId,
      ports,
      (detail, source) => {
        if (!active) return;
        setRoute(detail);
        setNotice(
          source === "cache" ? "Actualizando la información guardada…" : "",
        );
      },
      () => {
        if (active)
          setNotice(
            "Consulta la copia guardada. El mapa puede necesitar conexión.",
          );
      },
    ).catch((reason: unknown) => {
      if (!active) return;
      setRoute(null);
      setError(
        reason instanceof Error && reason.message.startsWith("Ruta ")
          ? reason.message
          : "No se pudo abrir la ruta. Comprueba tu conexión y vuelve a intentar.",
      );
    });
    void tileCacheDB.get(routeId).then(
      (saved) => {
        if (active) setRecord(saved);
      },
      () => {
        if (active) setStorageError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [initialRoute, routeId, version]);

  return {
    route,
    record,
    setRecord,
    storageError,
    notice,
    error,
    retry: () => setVersion((v) => v + 1),
  };
}
