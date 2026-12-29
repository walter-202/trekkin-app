import type { RouteModel } from "./types";
import type { RoutePlan } from "./plan";

/** The base revision comes from the last server acknowledgement, never the local edit time. */
export class DraftConflict extends Error {
  constructor(readonly cloud: RouteModel) {
    super("Este borrador cambió en otro dispositivo. Conservamos tus cambios locales.");
  }
}
export function assertDraftRevision(
  cloud: RouteModel | null,
  uid: string,
  expected: number | null,
) {
  if (!cloud) {
    if (expected === null) return;
    throw new Error(
      "El borrador ya no está disponible. Tus cambios permanecen en este dispositivo.",
    );
  }
  if (cloud.creatorId !== uid || cloud.status !== "draft")
    throw new Error("Esta ruta ya no es un borrador editable de tu cuenta.");
  if (expected === null || cloud.updatedAt !== expected) throw new DraftConflict(cloud);
}

export function nextDraftRevision(plan: RoutePlan) {
  return Math.max(Date.now(), (plan.remoteUpdatedAt ?? plan.updatedAt) + 1);
}

export function duplicateDraft(plan: RoutePlan): RoutePlan {
  return {
    ...plan,
    id: "",
    title: plan.title.slice(0, 190) + " (copia)",
    status: "planning",
    startPointConfirmed: false,
    remoteUpdatedAt: undefined,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}
