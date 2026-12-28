import React, { useEffect } from "react";
import { ActionSurface, Button, EmptyState } from "../../components/ui";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  FlatList,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import {
  History,
  ChevronRight,
  ArrowUp,
  CloudOff,
  Route,
  Clock3,
  CalendarDays,
} from "lucide-react-native";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import { formatDuration, formatKm, formatDate } from "../../utils/format";
import { AndeanTheme } from "../../theme";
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
  const { width, fontScale } = useWindowDimensions();
  const columns = width / fontScale >= 820 ? 2 : 1;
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
          <Text accessibilityRole="alert" style={sheetStyles.muted}>
            {error}
          </Text>
          <Button
            title="Reintentar"
            onPress={() =>
              uid && void useActivityStore.getState().listActivities(uid)
            }
          />
        </ScrollView>
      ) : activities.length === 0 ? (
        <ScrollView contentContainerStyle={styles.center}>
          <EmptyState icon={History} title="Tu primera caminata"
            description="Cuando termines una ruta, aquí verás el mapa, las paradas y el tiempo que caminaste.">
            {onExplore && <Button title="Explorar rutas" onPress={onExplore} />}
          </EmptyState>
        </ScrollView>
      ) : (
        <FlatList
          key={columns}
          numColumns={columns}
          columnWrapperStyle={columns > 1 ? styles.columns : undefined}
          data={activities}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View style={styles.summary}>
              <Text style={styles.summaryTitle}>
                {activities.length}{" "}
                {activities.length === 1 ? "recorrido" : "recorridos"}
              </Text>
              <Text style={styles.distance}>
                {formatKm(
                  activities.reduce((sum, a) => sum + a.distanceCoveredKm, 0),
                )}{" "}
                en total
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const completed = item.status === "completed";
            return (
              <View style={columns > 1 ? styles.half : undefined}>
                <ActionSurface
                  feedbackMode="card"
                  onPress={() => onSelect(item.id)}
                  style={({ pressed, hovered, focused }) => [
                    styles.card,
                    (hovered || focused) && styles.cardHover,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Actividad ${item.routeTitle}`}
                >
                  <View style={styles.cardBody}>
                    <View style={styles.cardTop}>
                      <Text style={styles.routeTitle} numberOfLines={2}>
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
                          {completed ? "Completa" : "Incompleta"}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.metaRow}>
                      {[
                        {
                          key: "date",
                          Icon: CalendarDays,
                          value: formatDate(item.createdAt),
                        },
                        {
                          key: "dist",
                          Icon: Route,
                          value: formatKm(item.distanceCoveredKm),
                        },
                        {
                          key: "dur",
                          Icon: Clock3,
                          value: formatDuration(item.durationSeconds),
                        },
                      ].map(({ key, Icon, value }) => (
                        <View key={key} style={styles.stat}>
                          <Icon
                            size={14}
                            color={AndeanTheme.colors.successText}
                          />
                          <Text style={styles.metaText}>{value}</Text>
                        </View>
                      ))}
                    </View>
                    {!item.isSynced && (
                      <View style={styles.unsyncedRow}>
                        <CloudOff
                          size={12}
                          color={AndeanTheme.colors.warningText}
                        />
                        <Text style={styles.unsyncedText}>Sin sincronizar</Text>
                      </View>
                    )}
                  </View>
                  <ChevronRight
                    size={17}
                    color={AndeanTheme.colors.cta}
                  />
                </ActionSurface>
              </View>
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
  list: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 1120,
    padding: 20,
    gap: 12,
    paddingBottom: 32,
  },
  columns: { columnGap: "2%" },
  half: { width: "49%" },
  summary: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  summaryTitle: {
    color: AndeanTheme.colors.ink,
    fontSize: 16,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  distance: {
    color: AndeanTheme.colors.successText,
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  stat: { flexDirection: "row", gap: 5, alignItems: "center", paddingRight: 6 },
  card: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 16,
    padding: 16,
    shadowColor: AndeanTheme.colors.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  cardHover: {
    borderColor: AndeanTheme.colors.focus,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.09,
    shadowRadius: 14,
    elevation: 3,
  },
  cardBody: { flex: 1, gap: 10 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  routeTitle: {
    flex: 1,
    color: AndeanTheme.colors.ink,
    fontSize: 16,
    fontWeight: "800",
  },
  badge: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: AndeanTheme.borderRadius.full,
  },
  badgeCompleted: {
    backgroundColor: AndeanTheme.colors.successBg,
    borderColor: AndeanTheme.colors.successBorder,
  },
  badgeIncomplete: {
    backgroundColor: AndeanTheme.colors.field,
    borderColor: AndeanTheme.colors.fieldBorder,
  },
  badgeText: { fontSize: 11, fontWeight: "700" },
  badgeTextCompleted: { color: AndeanTheme.colors.successText },
  badgeTextIncomplete: { color: AndeanTheme.colors.inkSecondary },
  metaRow: {
    flexWrap: "wrap",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  metaText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  unsyncedRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  unsyncedText: {
    color: AndeanTheme.colors.warningText,
    fontSize: 11,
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
  pressed: { backgroundColor: AndeanTheme.colors.successBg },
});
