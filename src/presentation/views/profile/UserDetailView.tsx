import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { ShieldCheck, Lock, LockOpen, ArrowLeft } from "lucide-react-native";
import type {
  AccountLogEntry,
  UserProfile,
  UserRole,
} from "../../../core/domain/types";
import { GetUserDetailUseCase } from "../../../core/application/admin/GetUserDetail.usecase";
import { BlockUserUseCase } from "../../../core/application/admin/BlockUser.usecase";
import { UnblockUserUseCase } from "../../../core/application/admin/UnblockUser.usecase";
import { AssignRoleUseCase } from "../../../core/application/admin/AssignRole.usecase";
import { userProfileService } from "../../../infrastructure/database/userProfileService";
import { accountLogService } from "../../../infrastructure/database/accountLogService";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { AndeanTheme } from "../../theme";
import { ActionSurface, Banner, Button } from "../../components/ui";
import { ScreenShell, sheetStyles } from "../../components/layout";
import { ConfirmActionModal } from "./ConfirmActionModal";
import { formatDate } from "../../utils/format";

interface UserDetailViewProps {
  userId: string;
  onBack: () => void;
}

type PendingAction =
  { type: "block" } | { type: "unblock" } | { type: "role"; role: UserRole };

const ROLE_OPTIONS: Array<{ role: UserRole; label: string }> = [
  { role: "user", label: "Usuario" },
  { role: "admin", label: "Admin" },
];

const ACTION_LABEL: Record<AccountLogEntry["action"], string> = {
  block: "Bloqueo",
  unblock: "Desbloqueo",
  role_change: "Cambio de rol",
};

const ROLE_LABEL: Record<UserRole, string> = {
  user: "Usuario",
  admin: "Admin",
};

const successMessageFor = (action: PendingAction, name: string): string => {
  if (action.type === "block")
    return `Cuenta de ${name} bloqueada correctamente.`;
  if (action.type === "unblock")
    return `La cuenta de ${name} está activa nuevamente.`;
  return `Rol de ${name} actualizado a ${action.role === "admin" ? "Administrador" : "Usuario"}.`;
};

/**
 * HU-10 C3-C10/T2 + T3 + T4 + T5 — Detalle de usuario con acciones
 * Bloquear / Desbloquear / Asignar rol, todas con confirmación previa.
 * Solo alcanzable por admin (Gate + hasRole(['admin'])).
 * Capas duales: identidad en shell oscuro, datos/acciones en hoja blanca.
 */
export const UserDetailView: React.FC<UserDetailViewProps> = ({
  userId,
  onBack,
}) => {
  const { currentUser } = useAuth();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<PendingAction | null>(null);
  const [acting, setActing] = useState(false);
  const pending = useRef(false);
  const [logs, setLogs] = useState<AccountLogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    setLogsError(null);
    try {
      const items = await accountLogService.listAccountLogs(userId, 30);
      setLogs(items);
    } catch (err: unknown) {
      setLogsError(
        err instanceof Error
          ? err.message
          : "No se pudo cargar el historial de auditoría.",
      );
    } finally {
      setLogsLoading(false);
    }
  }, [userId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await GetUserDetailUseCase(userId, {
        getUserProfile: (uid) => userProfileService.getUserProfile(uid),
      });
      setUser(data);
      if (!data) setError("El usuario seleccionado ya no existe.");
    } catch (err: any) {
      setError(err?.message ?? "No se pudo cargar el detalle del usuario.");
    } finally {
      setLoading(false);
    }
    void loadLogs();
  }, [loadLogs, userId]);

  useEffect(() => {
    load();
  }, [load]);

  const isSelf = currentUser !== null && currentUser.uid === userId;

  const executeAction = useCallback(async () => {
    if (pending.current || !confirm || !currentUser || !user || currentUser.uid === user.uid) return;
    pending.current = true;
    setActing(true);
    setError(null);
    setSuccess(null);
    const ports = {
      getUserProfile: (uid: string) => userProfileService.getUserProfile(uid),
      updateUserProfile: (uid: string, updates: Partial<UserProfile>) =>
        userProfileService.updateUserProfile(uid, updates),
      createAccountLog: (entry: AccountLogEntry) =>
        accountLogService.createLog(entry),
      applyWithLog: (
        uid: string,
        updates: Partial<UserProfile>,
        entry: AccountLogEntry,
      ) =>
        userProfileService.applyAdminUserMutationWithLog(uid, updates, entry),
    };
    try {
      if (confirm.type === "block") {
        await BlockUserUseCase(
          { targetUid: user.uid, actor: currentUser },
          ports,
        );
      } else if (confirm.type === "unblock") {
        await UnblockUserUseCase(
          { targetUid: user.uid, actor: currentUser },
          ports,
        );
      } else {
        await AssignRoleUseCase(
          { targetUid: user.uid, role: confirm.role, actor: currentUser },
          ports,
        );
      }
      setSuccess(successMessageFor(confirm, user.displayName));
      setConfirm(null);
      await load();
    } catch (err: unknown) {
      setConfirm(null);
      setError(err instanceof Error ? err.message : "No se pudo completar la operación.");
    } finally {
      pending.current = false;
      setActing(false);
    }
  }, [confirm, currentUser, user, load]);

  const roleTitle =
    confirm?.type === "role"
      ? `Asignar rol ${confirm.role === "admin" ? "Administrador" : "Usuario"}`
      : "";
  const confirmTitle =
    confirm?.type === "block"
      ? "Bloquear cuenta"
      : confirm?.type === "unblock"
        ? "Desbloquear cuenta"
        : roleTitle;
  const confirmMessage =
    confirm?.type === "block"
      ? `¿Bloquear a ${user?.displayName}? Ya no podrá iniciar sesión y su sesión activa se cerrará.`
      : confirm?.type === "unblock"
        ? `¿Desbloquear a ${user?.displayName}? Podrá volver a iniciar sesión normalmente.`
        : `¿Asignar el rol ${confirm && confirm.type === "role" && confirm.role === "admin" ? "Administrador" : "Usuario"} a ${user?.displayName}?`;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={AndeanTheme.colors.primaryDark} />
        <Text style={sheetStyles.muted}>Cargando información del usuario…</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.center}>
        <Banner tone="error" message={error ?? "Usuario no encontrado."} />
        <Button title="Reintentar" onPress={load} />
        <ActionSurface
          onPress={onBack}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Volver a la lista de usuarios"
        >
          <Text style={styles.backBtnText}>Volver a la lista</Text>
        </ActionSurface>
      </View>
    );
  }

  const handle = user.username ?? user.email.split("@")[0];

  return (
    <ScreenShell
      header={
        <>
          <View style={styles.topBar}>
            <ActionSurface
              dark
              onPress={onBack}
              hitSlop={8}
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Volver a la lista de usuarios"
            >
              <ArrowLeft size={16} color={AndeanTheme.colors.primaryLight} />
              <Text style={styles.linkText}>Usuarios</Text>
            </ActionSurface>
            <View style={styles.badge}>
              <ShieldCheck size={12} color={AndeanTheme.colors.amberLight} />
              <Text style={styles.badgeText}>ADMINISTRACIÓN</Text>
            </View>
          </View>
          <View style={styles.identity}>
            <Text style={styles.title} numberOfLines={2} accessibilityRole="header">{user.displayName}</Text>
            <Text style={styles.handle} numberOfLines={1}>@{handle}</Text>
          </View>
        </>
      }
    >
      {error ? <Banner tone="error" message={error} /> : null}
      {success ? <Banner tone="success" message={success} /> : null}

      <Text style={sheetStyles.sectionTitle}>Información de la cuenta</Text>
      <View style={sheetStyles.card}>
        <InfoRow label="Correo electrónico" value={user.email} />
        <View style={sheetStyles.divider} />
        <InfoRow label="ID de usuario" value={user.uid} />
        <View style={sheetStyles.divider} />
        <InfoRow
          label="Registro"
          value={user.createdAt ? formatDate(user.createdAt) : "Sin fecha"}
        />
        <View style={sheetStyles.divider} />
        <InfoRow
          label="Rol actual"
          value={user.role === "admin" ? "Administrador" : "Usuario"}
        />
        <View style={sheetStyles.divider} />
        <InfoRow
          label="Estado de la cuenta"
          value={user.isBlocked ? "Bloqueada" : "Activa"}
        />
      </View>

      {isSelf ? (
        <View style={styles.selfNote}>
          <Text style={styles.selfNoteText}>
            Esta es tu cuenta. Solo otro administrador puede cambiar tu rol o bloquear tu acceso.
          </Text>
        </View>
      ) : (
        <>
          <Text style={sheetStyles.sectionTitle}>Asignar rol</Text>
          <View style={styles.chips}>
            {ROLE_OPTIONS.map((opt) => {
              const active = user.role === opt.role;
              return (
                <ActionSurface
                  key={opt.role}
                  onPress={() => setConfirm({ type: "role", role: opt.role })}
                  disabled={active}
                  style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`Asignar rol ${opt.label}`}
                  accessibilityState={{ selected: active, disabled: active }}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                  >
                    {active ? `Rol actual · ${opt.label}` : opt.label}
                  </Text>
                </ActionSurface>
              );
            })}
          </View>

          <View style={sheetStyles.actions}>
            <ActionSurface
              onPress={() =>
                setConfirm({ type: user.isBlocked ? "unblock" : "block" })
              }
              style={({ pressed }) => [
                styles.actionBtn, pressed && styles.pressed,
                user.isBlocked ? styles.unblockBtn : styles.blockBtn,
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                user.isBlocked ? "Desbloquear cuenta" : "Bloquear cuenta"
              }
            >
              {user.isBlocked ? (
                <LockOpen size={16} color={AndeanTheme.colors.white} />
              ) : (
                <Lock size={16} color={AndeanTheme.colors.errorText} />
              )}
              <Text style={[styles.actionBtnText, !user.isBlocked && styles.dangerText]}>
                {user.isBlocked ? "Desbloquear cuenta" : "Bloquear cuenta"}
              </Text>
            </ActionSurface>
          </View>
        </>
      )}

      <Text style={sheetStyles.sectionTitle}>Historial de auditoría</Text>
      <View style={sheetStyles.card}>
        {logsLoading ? (
          <View style={styles.logsState}>
            <ActivityIndicator
              color={AndeanTheme.colors.primaryDark}
              size="small"
            />
            <Text style={sheetStyles.muted}>Cargando auditoría…</Text>
          </View>
        ) : logsError ? (
          <View style={styles.logsErrorWrap}>
            <Banner tone="error" message={logsError} />
            <Button title="Reintentar historial" variant="outline-muted" onPress={loadLogs} />
          </View>
        ) : logs.length === 0 ? (
          <View style={styles.logsState}>
            <Text style={sheetStyles.muted}>
              Sin eventos de auditoría registrados.
            </Text>
          </View>
        ) : (
          logs.map((entry, idx) => (
            <View key={entry.id}>
              {idx > 0 ? <View style={sheetStyles.divider} /> : null}
              <View style={styles.logRow}>
                <View style={styles.logTop}>
                  <Text style={styles.logAction}>
                    {ACTION_LABEL[entry.action]}
                  </Text>
                  <Text style={styles.logDate}>
                    {formatDate(entry.createdAt)} · {new Date(entry.createdAt).toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit", hour12: false })}
                  </Text>
                </View>
                <Text style={styles.logMeta}>
                  {entry.actorName || entry.actorId}
                  {entry.action === "role_change" &&
                  entry.previousRole &&
                  entry.newRole
                    ? ` · ${ROLE_LABEL[entry.previousRole]} → ${ROLE_LABEL[entry.newRole]}`
                    : ""}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      <ConfirmActionModal
        visible={confirm !== null}
        title={confirmTitle}
        message={confirmMessage}
        confirmLabel={
          confirm?.type === "block"
            ? "Sí, bloquear"
            : confirm?.type === "unblock"
              ? "Sí, desbloquear"
              : "Sí, asignar rol"
        }
        tone={confirm?.type === "block" ? "danger" : "primary"}
        loading={acting}
        onConfirm={executeAction}
        onCancel={() => {
          if (!acting) setConfirm(null);
        }}
      />
    </ScreenShell>
  );
};

const InfoRow: React.FC<{ label: string; value: string }> = ({
  label,
  value,
}) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue} selectable>
      {value}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  pressed: { opacity: 0.72 },
  dangerText: { color: AndeanTheme.colors.errorText },
  center: {
    flex: 1,
    backgroundColor: AndeanTheme.colors.sheet,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 16,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: AndeanTheme.spacing.sm,
  },
  link: {
    minHeight: AndeanTheme.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  linkText: {
    color: AndeanTheme.colors.primaryLight,
    fontSize: 12,
    fontWeight: "800",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: AndeanTheme.colors.card,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.borderLight,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: AndeanTheme.borderRadius.full,
  },
  badgeText: {
    color: AndeanTheme.colors.amberLight,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  identity: { gap: 4 },
  title: {
    color: AndeanTheme.colors.white,
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  handle: {
    color: AndeanTheme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  infoRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 5,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  infoLabel: { color: AndeanTheme.colors.inkSecondary, fontSize: 12 },
  infoValue: {
    color: AndeanTheme.colors.ink,
    fontSize: 12,
    fontWeight: "700",
    flexShrink: 1,
    textAlign: "left",
  },
  chips: { flexDirection: "row", gap: 8 },
  chip: {
    minHeight: AndeanTheme.touchTarget,
    justifyContent: "center",
    flex: 1,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    backgroundColor: AndeanTheme.colors.field,
    borderRadius: AndeanTheme.borderRadius.md,
    paddingVertical: 12,
    alignItems: "center",
  },
  chipActive: {
    backgroundColor: AndeanTheme.colors.successBg,
    borderColor: AndeanTheme.colors.successBorder,
  },
  chipText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    fontWeight: "800",
  },
  chipTextActive: { color: AndeanTheme.colors.successText },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    borderRadius: AndeanTheme.borderRadius.md,
  },
  blockBtn: { backgroundColor: AndeanTheme.colors.errorBg, borderWidth: 1, borderColor: AndeanTheme.colors.errorBorder },
  unblockBtn: { backgroundColor: AndeanTheme.colors.cta },
  actionBtnText: {
    color: AndeanTheme.colors.white,
    fontSize: 13,
    fontWeight: "800",
  },
  selfNote: {
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: AndeanTheme.borderRadius.md,
    padding: 14,
  },
  selfNoteText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  backBtn: {
    minHeight: AndeanTheme.touchTarget,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    backgroundColor: AndeanTheme.colors.sheet,
    borderRadius: AndeanTheme.borderRadius.md,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  backBtnText: {
    color: AndeanTheme.colors.ink,
    fontSize: 12,
    fontWeight: "800",
  },
  logsState: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 16,
  },
  logsErrorWrap: { padding: 12 },
  logRow: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
  logTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  logAction: {
    color: AndeanTheme.colors.ink,
    fontSize: 12,
    fontWeight: "800",
  },
  logDate: {
    color: AndeanTheme.colors.fieldHint,
    fontSize: 11,
  },
  logMeta: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 13,
  },
});
