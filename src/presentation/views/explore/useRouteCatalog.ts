import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ListPublishedRoutesPaginatedUseCase,
  mergePublishedRoutePages,
  type PublishedRoutesPage,
} from "../../../core/application/explore/ListPublishedRoutesPaginated.usecase";
import { filterPublishedRoutes } from "../../../core/application/explore/SearchRoutes.usecase";
import {
  RouteFiltersSchema,
  type RouteFilters,
} from "../../../core/domain/route.schemas";
import { routeService } from "../../../infrastructure/database/routeService";

const PAGE_SIZE = 20;
export type CatalogFilters = Pick<
  RouteFilters,
  "texto" | "dificultad" | "distanceRange" | "durationRange"
>;
const defaults: CatalogFilters = RouteFiltersSchema.parse({});

/** Paginación por cursor. Un fallo de la página siguiente conserva las anteriores. */
export function useRouteCatalog() {
  const [page, setPage] = useState<PublishedRoutesPage | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "error" | "offline">("loading");
  const [filters, setFilters] = useState(defaults);
  const busy = useRef(false);

  const fetchPage = useCallback(async (cursor?: unknown) => {
    if (busy.current) return;
    busy.current = true;
    setPhase("loading");
    try {
      const next = await ListPublishedRoutesPaginatedUseCase(
        PAGE_SIZE,
        cursor,
        {
          listPublishedPage: (size, last) =>
            routeService.listPublishedRoutesPaginated(size, last),
        },
      );
      setPage((previous) =>
        previous && cursor != null
          ? {
              ...next,
              routes: mergePublishedRoutePages(previous.routes, next.routes),
            }
          : next,
      );
      setPhase("ready");
    } catch (error) {
      const unavailable = error instanceof Error && "code" in error &&
        error.code === "unavailable";
      setPhase(unavailable && cursor == null ? "offline" : "error");
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    void fetchPage();
  }, [fetchPage]);

  const results = useMemo(
    () =>
      filterPublishedRoutes(
        page?.routes ?? [],
        RouteFiltersSchema.parse(filters),
      ),
    [filters, page],
  );
  const hasMore = Boolean(page?.hasMore && page.lastVisible != null);
  const loadMore = () => {
    if (hasMore && phase === "ready") void fetchPage(page?.lastVisible);
  };

  return {
    results,
    catalogEmpty: page?.routes.length === 0,
    hasMore,
    phase,
    loadMore,
    retry: () => void fetchPage(page?.lastVisible),
    filters,
    setFilter: (patch: Partial<CatalogFilters>) =>
      setFilters((current) => ({ ...current, ...patch })),
    clear: () => setFilters(defaults),
    filtered: Boolean(
      filters.texto.trim() ||
      filters.dificultad ||
      filters.distanceRange !== "all" ||
      filters.durationRange !== "all",
    ),
  };
}
