import React, { useEffect, useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { ScreenShell } from "../../components/layout";
import { HistoryView } from "./HistoryView";
import { ActivityDetailView } from "./ActivityDetailView";
import { AndeanTheme } from "../../theme";

interface HistoryHubViewProps {
  onClose: () => void;
  onRepeatReady: () => void;
  onExplore: () => void;
  onDetailChange: (open: boolean) => void;
}

/**
 * HU-06 — Acceso directo al historial de actividades desde el menú lateral.
 * Lista + detalle sin pasar por el flujo de realizar una ruta.
 */
export const HistoryHubView: React.FC<HistoryHubViewProps> = ({ onClose, onExplore, onDetailChange, onRepeatReady }) => {
  const [detailId, setDetailId] = useState<string | null>(null);

  useEffect(() => {
    onDetailChange(detailId !== null);
    return () => onDetailChange(false);
  }, [detailId, onDetailChange]);

  if (detailId) {
    return (
      <ScreenShell
        body="none"
        darkZoneStyle={styles.wideHeader}
        header={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver al historial"
            onPress={() => setDetailId(null)}
            style={styles.back}
          >
            <Text style={styles.link}>‹ Mis actividades</Text>
          </Pressable>
        }
      >
        <ActivityDetailView onRepeatReady={onRepeatReady} id={detailId} onBack={() => setDetailId(null)} />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell
      body="none"
      darkZoneStyle={styles.wideHeader}
      header={
        <>
          <View style={styles.topBar}>
            <Pressable
              style={styles.back}
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Volver al inicio"
            >
              <Text style={styles.link}>Inicio</Text>
            </Pressable>
            <View style={styles.badge}>
              <View style={styles.badgeDot} />
              <Text style={styles.badgeText}>Historial</Text>
            </View>
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>Mis actividades</Text>
            <Text style={styles.session}>
              Consulta tus recorridos, fotos y archivos GPX.
            </Text>
          </View>
        </>
      }
    >
      <HistoryView
        onExplore={onExplore}
        onSelect={(id) => setDetailId(id)}
      />
    </ScreenShell>
  );
};

const styles = StyleSheet.create({
  wideHeader: { maxWidth: 1120 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  back: { minHeight: AndeanTheme.touchTarget, minWidth: AndeanTheme.touchTarget, justifyContent: "center" },
  link: {
    color: AndeanTheme.colors.textSecondary,
    fontSize: 14,
    fontWeight: "700",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: AndeanTheme.colors.card,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.border,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: AndeanTheme.colors.primaryLight,
  },
  badgeText: {
    color: AndeanTheme.colors.primaryLight,
    fontSize: 12,
    fontWeight: "700",
  },
  titleBlock: { gap: 4, marginBottom: 4 },
  title: {
    color: AndeanTheme.colors.text,
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  session: {
    color: AndeanTheme.colors.textSecondary,
    fontSize: 14,
    lineHeight: 17,
  },
});
