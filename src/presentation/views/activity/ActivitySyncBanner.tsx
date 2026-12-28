import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { CloudCheck, CloudOff, HardDrive } from "lucide-react-native";
import type { TrekkinActivity } from "../../../core/domain/types";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { Button } from "../../components/ui";
import { AndeanTheme } from "../../theme";

interface Props {
  activity: TrekkinActivity;
  downloadedPoints?: number;
}

export function ActivitySyncBanner({ activity, downloadedPoints = 0 }: Props) {
  const uid = useAuth().currentUser?.uid;
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState(false);
  const local = activity.recordedPoints.length > 0;
  const synced = activity.isSynced;
  const failed = activity.gpx?.status === "failed";
  const retry = !synced && local && failed && uid === activity.userId;
  const Icon = synced ? CloudCheck : failed ? CloudOff : HardDrive;
  const message = synced
    ? downloadedPoints
      ? `GPX recuperado de la nube · ${downloadedPoints} puntos`
      : "Recorrido guardado y sincronizado en la nube"
    : !local
      ? activity.gpx?.status === "pending" && activity.gpx.byteSize == null
        ? "Sin puntos locales para sincronizar en este dispositivo."
        : "El trazado aún no está disponible en este dispositivo."
      : localError
        ? "No pudimos leer el archivo local. Vuelve a intentarlo."
        : failed
          ? "El recorrido está guardado aquí. No se pudo subir el GPX a la nube."
          : "Recorrido guardado aquí. Sincronización pendiente.";

  const sync = async () => {
    if (!uid || busy || !retry) return;
    setBusy(true);
    setLocalError(false);
    try {
      await useActivityStore
        .getState()
        .processSyncQueue({ uid, activityId: activity.id, force: true });
    } catch {
      setLocalError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.box, synced && styles.success]}>
      <View style={styles.row}>
        <Icon
          size={18}
          color={synced ? colors.successText : colors.warningText}
        />
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.text, synced && styles.synced]}
        >
          {message}
        </Text>
      </View>
      {retry && (
        <Button
          title="Reintentar sincronización"
          onPress={sync}
          loading={busy}
          variant="outline-muted"
        />
      )}
    </View>
  );
}

const { colors, spacing, borderRadius, typography } = AndeanTheme;
const styles = StyleSheet.create({
  box: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.warningBg,
  },
  success: { backgroundColor: colors.successBg },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  text: {
    flex: 1,
    color: colors.warningText,
    fontWeight: "600",
    fontSize: typography.sizes.sm,
    lineHeight: 19,
  },
  synced: { color: colors.successText },
});
