import { ChangePasswordSchema } from '../../domain/auth.schemas';

/**
 * HU-02 (BK-042) — Cambio de contraseña con reautenticación previa.
 * Caso de uso puro: valida con Zod, exige reautenticación antes de actualizar
 * y traduce errores de proveedor/red a mensajes claros en español.
 */

export interface ChangePasswordPorts {
  reauthenticate: (currentPassword: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  isNetworkError?: (err: unknown) => boolean;
}

function defaultIsNetworkError(err: unknown): boolean {
  const e = err as { code?: unknown; message?: unknown } | null;
  const code = String(e?.code ?? '').toLowerCase();
  const msg = String(e?.message ?? '').toLowerCase();
  return (
    code.includes('network') ||
    code.includes('timeout') ||
    code.includes('unavailable') ||
    code.includes('deadline') ||
    code.includes('offline') ||
    msg.includes('network') ||
    msg.includes('offline') ||
    msg.includes('failed to fetch') ||
    msg.includes('load failed')
  );
}

function mapPasswordError(
  err: unknown,
  step: 'reauthenticate' | 'update',
  isNetwork: (e: unknown) => boolean,
): Error {
  if (isNetwork(err)) {
    return new Error(
      step === 'reauthenticate'
        ? 'Sin conexión. No se pudo verificar tu contraseña actual. Reintenta con red.'
        : 'Sin conexión. No se pudo actualizar la contraseña. Reintenta con red.',
    );
  }
  const code = String((err as { code?: unknown } | null)?.code ?? '').toLowerCase();
  if (code.includes('wrong-password') || code.includes('invalid-credential') || code.includes('invalid-login-credentials')) {
    return new Error('La contraseña actual es incorrecta.');
  }
  if (code.includes('weak-password')) {
    return new Error('La nueva contraseña es muy débil. Usa al menos 8 caracteres.');
  }
  if (code.includes('requires-recent-login')) {
    return new Error('Por seguridad, vuelve a iniciar sesión antes de cambiar tu contraseña.');
  }
  if (code.includes('too-many-requests')) {
    return new Error('Demasiados intentos. Espera un momento antes de reintentar.');
  }
  if (code.includes('operation-not-allowed') || code.includes('user-mismatch')) {
    return new Error('Tu método de inicio de sesión no permite cambiar la contraseña aquí.');
  }
  return new Error(
    step === 'reauthenticate'
      ? 'No se pudo verificar tu contraseña actual.'
      : 'No se pudo actualizar la contraseña. Intenta nuevamente.',
  );
}

export async function ChangePasswordUseCase(
  args: unknown,
  ports: ChangePasswordPorts,
): Promise<void> {
  const parsed = ChangePasswordSchema.parse(args);
  const checkNetwork = ports.isNetworkError ?? defaultIsNetworkError;

  try {
    await ports.reauthenticate(parsed.currentPassword);
  } catch (err) {
    throw mapPasswordError(err, 'reauthenticate', checkNetwork);
  }

  try {
    await ports.updatePassword(parsed.newPassword);
  } catch (err) {
    throw mapPasswordError(err, 'update', checkNetwork);
  }
}
