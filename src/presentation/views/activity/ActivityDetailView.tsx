import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Image,
} from "react-native";
import { CloudOff, MapPin } from "lucide-react-native";
import { TrekMap } from "../../components/map/TrekMap";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import { DownloadActivityGpxUseCase } from "../../../core/application/activity/activityGpx";
import { parseGPX } from "../../../core/domain/trackFormats";
import { formatDuration, formatKm, formatDate } from "../../utils/format";
import type { Coordinates, TrekkinActivity } from "../../../core/domain/types";
import { AndeanTheme } from "../../theme";
import { Banner } from "../../components/ui";

/**
 * HU-06 / HU-12 — Detalle de una actividad ya realizada (desde el historial o el resumen).
 * Muestra el recorrido registrado en el mapa (descargando el GPX remoto si el
 * documento Firestore no trae puntos en línea), las métricas finales y las
 * paradas registradas con sus fotos locales.
 */
interface ActivityDetailViewProps {
  id?: string;
  activity?: TrekkinActivity;
  onBack: () => void;
}

export const ActivityDetailView: React.FC<ActivityDetailViewProps> = ({
  id,
  activity: initialActivity,
  onBack,
}) => {
  const { currentUser } = useAuth();
  const error = useActivityStore((s) => s.error);

  const [activity, setActivity] = useState<TrekkinActivity | null>(
    initialActivity ?? null,
  );
  const [loading, setLoading] = useState(initialActivity ? false : true);
  const [remotePoints, setRemotePoints] = useState<Coordinates[] | null>(null);
  const [gpxLoading, setGpxLoading] = useState(false);
  const [gpxError, setGpxError] = useState<string | null>(null);

  const storeActivity = useActivityStore((s) =>
    activity ? s.activities.find((a) => a.id === activity.id) : null,
  );
  const displayActivity = storeActivity ?? activity;

  useEffect(() => {
    if (initialActivity) {
      setActivity(initialActivity);
      setLoading(false);
      return;
    }
    const uid = currentUser?.uid;
    if (!uid || !id) return;
    let active = true;
    (async () => {
      const result = await useActivityStore.getState().loadActivity(id, uid);
      if (!active) return;
      setActivity(result);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [currentUser, id, initialActivity]);

  useEffect(() => {
    setRemotePoints(null);
    setGpxError(null);
    if (
      !displayActivity ||
      displayActivity.recordedPoints.length > 0 ||
      displayActivity.gpx?.status !== "uploaded"
    ) {
      return;
    }
    let active = true;
    setGpxLoading(true);
    void (async () => {
      try {
        const { activityGpxService } = await import(
          "../../../infrastructure/database/activityGpxService"
        );
        const bytes = await DownloadActivityGpxUseCase(
          displayActivity.userId,
          displayActivity.id,
          activityGpxService,
        );
        if (!active) return;
        const xml = new TextDecoder().decode(bytes);
        const parsed = parseGPX(xml);
        setRemotePoints(parsed.points);
      } catch (err: unknown) {
        if (!active) return;
        setGpxError(
          err instanceof Error
            ? err.message
            : "No se pudo descargar el trazado GPX de la nube.",
        );
      } finally {
        if (active) setGpxLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [
    displayActivity?.id,
    displayActivity?.userId,
    displayActivity?.recordedPoints.length,
    displayActivity?.gpx?.status,
  ]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={AndeanTheme.colors.primary} />
      </View>
    );
  }

  if (!displayActivity) {
    return (
      <View style={styles.center}>
        <CloudOff size={24} color={AndeanTheme.colors.inkSecondary} />
        <Text style={styles.muted}>
          {error ?? "No se pudo cargar la actividad."}
        </Text>
        <Pressable
          onPress={onBack}
          style={styles.retryBtn}
          accessibilityRole="button"
        >
          <Text style={styles.retryText}>VOLVER</Text>
        </Pressable>
      </View>
    );
  }

  const completed = displayActivity.status === "completed";
  const trackPoints =
    displayActivity.recordedPoints.length > 0
      ? displayActivity.recordedPoints
      : remotePoints ?? [];
  const checkpoints = displayActivity.checkpoints ?? [];
  const first = trackPoints[0];
  const last = trackPoints[trackPoints.length - 1];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.head}>
        <Text style={styles.title}>{displayActivity.routeTitle}</Text>
        <View
          style={[
            styles.badge,
            completed ? styles.badgeCompleted : styles.badgeIncomplete,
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

      {!displayActivity.isSynced && (
        <View style={styles.syncBanner}>
          <Text style={styles.syncText}>
            Esta actividad se encuentra guardada en el dispositivo y se
            sincronizará automáticamente al detectar conexión.
          </Text>
        </View>
      )}

      {gpxLoading ? (
        <View style={styles.gpxStatus}>
          <ActivityIndicator color={AndeanTheme.colors.primary} size="small" />
          <Text style={styles.muted}>Cargando trazado GPX…</Text>
        </View>
      ) : null}

      {gpxError ? <Banner tone="error" message={gpxError} /> : null}

      <TrekMap
        track={trackPoints}
        pointsOfInterest={checkpoints}
        start={
          first
            ? { lat: first.lat, lng: first.lng, name: "Inicio del recorrido" }
            : undefined
        }
        end={
          last
            ? { lat: last.lat, lng: last.lng, name: "Fin del recorrido" }
            : undefined
        }
        fitTo={trackPoints}
        height={260}
      />

      <View style={styles.metricsCard}>
        <Text style={styles.metricsLabel}>MÉTRICAS</Text>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Distancia recorrida</Text>
          <Text style={styles.metricValue}>
            {formatKm(displayActivity.distanceCoveredKm)}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Distancia restante</Text>
          <Text style={styles.metricValue}>
            {formatKm(displayActivity.remainingDistanceKm)}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Duración</Text>
          <Text style={styles.metricValue}>
            {formatDuration(displayActivity.durationSeconds)}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Puntos registrados</Text>
          <Text style={styles.metricValue}>{trackPoints.length}</Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Fecha</Text>
          <Text style={styles.metricValue}>
            {formatDate(displayActivity.createdAt)}
          </Text>
        </View>
      </View>

      {checkpoints.length > 0 ? (
        <View style={styles.checkpointsCard}>
          <Text style={styles.metricsLabel}>
            PARADAS ({checkpoints.length})
          </Text>
          {checkpoints.map((cp) => (
            <View key={cp.id} style={styles.checkpointItem}>
              <View style={styles.checkpointHeader}>
                <MapPin size={14} color={AndeanTheme.colors.primaryDark} />
                <Text style={styles.checkpointName}>{cp.name}</Text>
                <Text style={styles.checkpointCategory}>
                  {cp.category.replace("_", " ")}
                </Text>
              </View>
              {cp.notes ? (
                <Text style={styles.checkpointNotes}>{cp.notes}</Text>
              ) : null}
              {cp.photoUrl ? (
                <Image
                  source={{ uri: cp.photoUrl }}
                  style={styles.checkpointPhoto}
                  resizeMode="cover"
                  accessibilityLabel={`Foto de ${cp.name}`}
                />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: {
    flex: 1,
    color: AndeanTheme.colors.ink,
    fontSize: 16,
    fontWeight: "900",
  },
  badge: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
  },
  badgeCompleted: {
    backgroundColor: "rgba(245,158,11,0.15)",
    borderColor: "rgba(245,158,11,0.4)",
  },
  badgeIncomplete: {
    backgroundColor: AndeanTheme.colors.field,
    borderColor: AndeanTheme.colors.fieldBorder,
  },
  badgeText: { fontSize: 9, fontWeight: "900", letterSpacing: 0.5 },
  badgeTextCompleted: { color: AndeanTheme.colors.amber },
  badgeTextIncomplete: { color: AndeanTheme.colors.inkSecondary },
  syncBanner: {
    backgroundColor: "rgba(250,204,21,0.12)",
    borderWidth: 1,
    borderColor: "rgba(250,204,21,0.35)",
    borderRadius: 12,
    padding: 10,
  },
  syncText: { color: AndeanTheme.colors.amber, fontSize: 11, lineHeight: 15 },
  gpxStatus: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 4,
  },
  metricsCard: {
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  metricsLabel: {
    color: AndeanTheme.colors.fieldHint,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    marginBottom: 2,
  },
  metricRow: { flexDirection: "row", alignItems: "center" },
  metricKey: { color: AndeanTheme.colors.inkSecondary, fontSize: 12, flex: 1 },
  metricValue: {
    color: AndeanTheme.colors.ink,
    fontSize: 12,
    fontWeight: "800",
  },
  checkpointsCard: {
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  checkpointItem: {
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  checkpointHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  checkpointName: {
    flex: 1,
    color: AndeanTheme.colors.ink,
    fontSize: 12,
    fontWeight: "800",
  },
  checkpointCategory: {
    color: AndeanTheme.colors.primaryDark,
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  checkpointNotes: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 11,
    lineHeight: 15,
  },
  checkpointPhoto: {
    width: "100%",
    height: 160,
    borderRadius: 10,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 24,
  },
  muted: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    textAlign: "center",
  },
  retryBtn: {
    marginTop: 6,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  retryText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 11,
    fontWeight: "800",
  },
});
