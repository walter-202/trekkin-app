import { z } from "zod";
import type { RouteModel } from "../../domain/types";
import { GetRouteDetailUseCase } from "./GetRouteDetail.usecase";

export interface GetRouteDetailWithCachePorts {
  getCached: (routeId: string) => Promise<RouteModel | null>;
  getById: (routeId: string) => Promise<RouteModel | null>;
  saveCached: (route: RouteModel) => Promise<void>;
  removeCached?: (routeId: string) => Promise<void>;
}

export type RouteDetailSource = "cache" | "server";
export type RouteDetailUpdate = (route: RouteModel, source: RouteDetailSource) => void;

const RouteIdSchema = z.string().trim().min(1, "La ruta debe tener id").max(128);

function errorText(error: unknown): string {
  const code = String(
    (error as { code?: unknown } | null | undefined)?.code ?? "",
  ).toLowerCase();
  const message = String(
    error instanceof Error ? error.message : (error ?? ""),
  ).toLowerCase();
  return `${code} ${message}`;
}

function isAuthoritativeRejectionError(error: unknown): boolean {
  const text = errorText(error);
  return (
    text.includes("ruta no encontrada") ||
    text.includes("no publicada") ||
    text.includes("not-found") ||
    text.includes("not_found") ||
    text.includes("permission-denied") ||
    text.includes("permission_denied") ||
    text.includes("missing or insufficient permissions") ||
    text.includes("insufficient permissions") ||
    text.includes("unauthenticated")
  );
}

function isTransientRefreshError(error: unknown): boolean {
  if (isAuthoritativeRejectionError(error)) return false;
  const text = errorText(error);
  return (
    text.includes("network") ||
    text.includes("offline") ||
    text.includes("unavailable") ||
    text.includes("timeout") ||
    text.includes("timed out") ||
    text.includes("deadline") ||
    text.includes("failed to fetch") ||
    text.includes("load failed") ||
    text.includes("econn") ||
    text.includes("socket") ||
    text.includes("aborted") ||
    text.includes("retry") ||
    text.includes("resource-exhausted") ||
    text.includes("internal") ||
    text.includes("sin conexi")
  );
}

/** Emits cached public detail immediately, then revalidates it from Firestore. */
export async function GetRouteDetailWithCacheUseCase(
  rawRouteId: string,
  ports: GetRouteDetailWithCachePorts,
  onUpdate: RouteDetailUpdate,
  onRefreshFailure: (error: unknown) => void,
): Promise<RouteModel> {
  const routeId = RouteIdSchema.parse(rawRouteId);
  let cached: RouteModel | null = null;
  try {
    cached = await ports.getCached(routeId);
  } catch {
    // A cache failure must not prevent the online detail request.
  }

  if (cached?.id === routeId && cached.status === "published") {
    onUpdate(cached, "cache");
  } else {
    cached = null;
  }

  try {
    const fresh = await GetRouteDetailUseCase(routeId, { getById: ports.getById });
    try {
      await ports.saveCached(fresh);
    } catch {
      // Persistence is opportunistic; the fresh server response remains usable.
    }
    onUpdate(fresh, "server");
    return fresh;
  } catch (error) {
    if (isAuthoritativeRejectionError(error)) {
      try {
        await ports.removeCached?.(routeId);
      } catch {
        // Best-effort eviction; still propagate the authoritative rejection.
      }
      throw error;
    }
    if (!cached || !isTransientRefreshError(error)) throw error;
    onRefreshFailure(error);
    return cached;
  }
}
