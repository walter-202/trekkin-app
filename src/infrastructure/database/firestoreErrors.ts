export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

/** Keep codes for cache and retry policies, but never expose account data or raw SDK errors. */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  _path: string | null
): never {
  const code = String((error as { code?: unknown } | null)?.code ?? "unknown");
  const reading = operationType === OperationType.GET || operationType === OperationType.LIST;
  const message = code === "permission-denied"
    ? "No tienes permiso para realizar esta operación."
    : code === "not-found"
      ? "El registro ya no está disponible."
      : ["deadline-exceeded", "unavailable", "network-request-failed"].includes(code)
        ? "Sin conexión. Comprueba tu red y vuelve a intentar."
        : reading
          ? "No se pudieron consultar los datos. Vuelve a intentar."
          : "No se pudieron guardar los cambios. Vuelve a intentar.";
  throw Object.assign(new Error(message), { code });
}
