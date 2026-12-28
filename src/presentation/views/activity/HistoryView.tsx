import React, { useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  FlatList,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { History, ChevronRight, ArrowUp, CloudOff, Route, Clock3, CalendarDays } from "lucide-react-native";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import { formatDuration, formatKm, formatDate } from "../../utils/format";
import { AndeanTheme } from "../../theme";
import { Button } from "../../components/ui";
import { sheetStyles } from "../../components/layout";

/**
 * HU-06 — Historial de actividades del usuario.
 * Fusiona las actividades sincronizadas (Firestore) con las pendientes de
 * sincronización guardadas localmente.
 * Contenido sobre la hoja blanca del hub ActivityView (capas duales).
 */
interface HistoryViewProps {
  onSelect: (id: string) => void;
  onExplore?: () => void;
  onBack: () => void;
  /** Oculta el título de sección cuando el padre ya lo muestra (p. ej. HistoryHubView). */
  showHeader?: boolean;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  onSelect,
  onExplore,
  onBack,
  showHeader = true,
}) => {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid;
  const records = useActivityStore((s) => s.activities);
  const activities = records.filter((activity) => activity.userId === uid);
  const isLoading = useActivityStore((s) => s.isLoading);
  const error = useActivityStore((s) => s.error);

  useEffect(() => {
    if (!uid) return;
    useActivityStore.getState().listActivities(uid);
  }, [uid]);

  return (
    <View style={styles.container}>
      {showHeader ? (
        <View style={styles.headerRow}>
          <Text style={sheetStyles.sectionTitle}>Mis actividades</Text>
        </View>
      ) : null}

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={AndeanTheme.colors.primaryDark} />
        </View>
      ) : error && activities.length === 0 ? (
        <ScrollView contentContainerStyle={styles.center}>
          <CloudOff size={24} color={AndeanTheme.colors.fieldIcon} />
          <Text accessibilityRole="alert" style={sheetStyles.muted}>{error}</Text>
          <Button title="Reintentar" onPress={() => uid && void useActivityStore.getState().listActivities(uid)} />
        </ScrollView>
      ) : activities.length === 0 ? (
        <ScrollView contentContainerStyle={styles.center}>
          <View style={styles.emptyIcon}><History size={36} color={AndeanTheme.colors.cta} /></View>
          <Text accessibilityRole="header" style={styles.emptyTitle}>Tu primera caminata</Text>
          <Text style={styles.emptyText}>
            Al finalizar una ruta podrás ver aquí el mapa, las paradas y el tiempo que caminaste.
          </Text>
          {onExplore && <Button title="Explorar rutas" onPress={onExplore} />}
        </ScrollView>
      ) : (
        <FlatList
          data={activities}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View style={styles.summary}>
              <Text style={styles.summaryTitle}>{activities.length} {activities.length === 1 ? "recorrido" : "recorridos"}</Text>
              <Text style={styles.distance}>{formatKm(activities.reduce((sum, a) => sum + a.distanceCoveredKm, 0))} en total</Text>
            </View>
          }
          renderItem={({ item }) => {
            const completed = item.status === "completed";
            return (
              <Pressable
                onPress={() => onSelect(item.id)}
                style={({ pressed }) => [
                  styles.card,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Actividad ${item.routeTitle}`}
              >
                <View style={styles.cardBody}>
                  <View style={styles.cardTop}>
                    <Text style={styles.routeTitle} numberOfLines={3}>
                      {item.routeTitle}
                    </Text>
                    <View
                      style={[
                        styles.badge,
                        completed
                          ? styles.badgeCompleted
                          : styles.badgeIncomplete,
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          completed
                            ? styles.badgeTextCompleted
                            : styles.badgeTextIncomplete,
                        ]}
                      >
                        {completed ? "COMPLETA" : "INCOMPLETA"}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.metaRow}>
                    {[
                      { Icon: CalendarDays, value: formatDate(item.createdAt) },
                      { Icon: Route, value: formatKm(item.distanceCoveredKm) },
                      { Icon: Clock3, value: formatDuration(item.durationSeconds) },
                    ].map(({ Icon, value }) => (
                      <View key={value} style={styles.stat}>
                        <Icon size={14} color={AndeanTheme.colors.successText} />
                        <Text style={styles.metaText}>{value}</Text>
                      </View>
                    ))}
                  </View>
                  {!item.isSynced && (
                    <View style={styles.unsyncedRow}>
                      <CloudOff size={11} color={AndeanTheme.colors.warningText} />
                      <Text style={styles.unsyncedText}>Sin sincronizar</Text>
                    </View>
                  )}
                </View>
                <ChevronRight size={16} color={AndeanTheme.colors.fieldIcon} />
              </Pressable>
            );
          }}
        />
      )}

      {showHeader && (
        <Pressable
          onPress={onBack}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <ArrowUp size={14} color={AndeanTheme.colors.inkSecondary} />
          <Text style={styles.backText}>Volver</Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRow: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 4 },
  list: { alignSelf: "center", width: "100%", maxWidth: 780, padding: 16, gap: 12, paddingBottom: 32 },
  emptyIcon: { borderRadius: 42, padding: 21, backgroundColor: AndeanTheme.colors.successBg, marginBottom: 8 },
  emptyTitle: { color: AndeanTheme.colors.ink, fontWeight: "800", fontSize: 22, textAlign: "center" },
  emptyText: { color: AndeanTheme.colors.inkSecondary, lineHeight: 21, fontSize: 15, maxWidth: 334, textAlign: "center", marginBottom: 14 },
  summary: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 6, padding: 4 },
  summaryTitle: { color: AndeanTheme.colors.ink, fontSize: 16, fontWeight: "800" },
  distance: { color: AndeanTheme.colors.successText, fontSize: 13, fontWeight: "700" },
  stat: { flexDirection: "row", gap: 4, alignItems: "center", paddingRight: 4 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 16,
    padding: 14,
  },
  cardBody: { flex: 1, gap: 12 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  routeTitle: {
    flex: 1,
    color: AndeanTheme.colors.ink,
    fontSize: 16,
    fontWeight: "800",
  },
  badge: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  badgeCompleted: {
    backgroundColor: AndeanTheme.colors.successBg,
    borderColor: AndeanTheme.colors.successBorder,
  },
  badgeIncomplete: {
    backgroundColor: AndeanTheme.colors.field,
    borderColor: AndeanTheme.colors.fieldBorder,
  },
  badgeText: { fontSize: 10, fontWeight: "900", letterSpacing: 0.5 },
  badgeTextCompleted: { color: AndeanTheme.colors.successText },
  badgeTextIncomplete: { color: AndeanTheme.colors.inkSecondary },
  metaRow: { flexWrap: "wrap", flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { color: AndeanTheme.colors.inkSecondary, fontSize: 12 },
  unsyncedRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  unsyncedText: {
    color: AndeanTheme.colors.warningText,
    fontSize: 10,
    fontWeight: "700",
  },
  center: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 24,
  },
  backBtn: {
    minHeight: AndeanTheme.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 12,
  },
  backText: { color: AndeanTheme.colors.inkSecondary, fontSize: 12 },
  pressed: { opacity: 0.8 },
});
