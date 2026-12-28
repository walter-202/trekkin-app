import { ExportGpxButton } from "./ExportGpxButton";
import { useActivityMap } from "./useActivityMap";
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
import { photoService, type PhotoResult } from "../../../infrastructure/media/photoService";
import { ActivitySyncBanner } from "./ActivitySyncBanner";
import { RouteMap } from "../../components/map/RouteMap";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import { DownloadActivityGpxUseCase } from "../../../core/application/activity/activityGpx";
import { parseGPX } from "../../../core/domain/trackFormats";
import { formatDuration, formatKm, formatDate } from "../../utils/format";
import type { Coordinates, TrekkinActivity } from "../../../core/domain/types";
import { AndeanTheme } from "../../theme";
import { Banner, Button } from "../../components/ui";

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

function CheckpointPhoto({ reference, name }: { reference: string; name: string }) {
  const [uri, setUri] = useState<string | null>();
  useEffect(() => {
    let active = true;
    let photo: PhotoResult | null = null;
    void photoService.open(reference).then((result) => {
      if (!active) {
        result?.release?.();
        return;
      }
      photo = result;
      setUri(result?.uri ?? null);
    }).catch(() => { if (active) setUri(null); });
    return () => {
      active = false;
      photo?.release?.();
    };
  }, [reference]);

  if (uri === undefined) return <ActivityIndicator color={AndeanTheme.colors.primaryDark} />;
  if (!uri) return <Text style={styles.checkpointNotes}>Foto no disponible en este dispositivo.</Text>;
  return (
    <Image
      source={{ uri }}
      onError={() => setUri(null)}
      style={styles.checkpointPhoto}
      resizeMode="contain"
      accessibilityLabel={`Foto de ${name}`}
    />
  );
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
  const [attempt, setAttempt] = useState(0);
  const [gpxLoading, setGpxLoading] = useState(false);
  const [gpxError, setGpxError] = useState<string | null>(null);

  const storeActivity = useActivityStore((s) =>
    activity ? s.activities.find((a) => a.id === activity.id) ?? (s.lastResult?.id === activity.id ? s.lastResult : null) : null,
  );
  const displayActivity = storeActivity ?? activity;
  const { map } = useActivityMap(displayActivity?.routeId);

  useEffect(() => {
    if (initialActivity) {
      setActivity(initialActivity);
      setLoading(false);
      return;
    }
    const uid = currentUser?.uid;
    if (!uid || !id) {
      setLoading(false);
      return;
    }
    setLoading(true);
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
  }, [currentUser?.uid, id, initialActivity, attempt]);

  useEffect(() => {
    setGpxLoading(false);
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
        if (displayActivity.gpx?.byteSize && bytes.byteLength !== displayActivity.gpx.byteSize) {
          throw new Error("El GPX recibido está incompleto.");
        }
        const xml = new TextDecoder().decode(bytes);
        const parsed = parseGPX(xml);
        if (!parsed.points.length) throw new Error("GPX sin trazado.");
        setRemotePoints(parsed.points);
      } catch (err: unknown) {
        if (!active) return;
        setGpxError("No se pudo recuperar el trazado GPX completo. Verifica tu conexión y vuelve a intentarlo.");
      } finally {
        if (active) setGpxLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [
    attempt,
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
        {id && currentUser && <Button title="Reintentar" variant="outline-green" onPress={() => setAttempt((n) => n + 1)} />}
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

      <ActivitySyncBanner activity={displayActivity} downloadedPoints={remotePoints?.length} />

      {gpxLoading ? (
        <View style={styles.gpxStatus}>
          <ActivityIndicator color={AndeanTheme.colors.primary} size="small" />
          <Text style={styles.muted}>Cargando trazado GPX…</Text>
        </View>
      ) : null}

      {gpxError && (
        <>
          <Banner tone="error" message={gpxError} />
          <Button title="Reintentar descarga del recorrido" variant="outline-green" onPress={() => setAttempt((n) => n + 1)} />
        </>
      )}
      {!gpxError && !gpxLoading && !trackPoints.length && (
        <Text style={styles.muted}>Esta actividad no tiene puntos GPS disponibles para mostrar en el mapa.</Text>
      )}
      {trackPoints.length > 0 && <RouteMap
        offlinePackPath={map?.path}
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
      />}

      <View style={styles.metricsCard}>
        <Text style={styles.metricsLabel}>MÉTRICAS</Text>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Distancia recorrida</Text>
          <Text style={styles.metricValue}>
            {formatKm(displayActivity.distanceCoveredKm)}
          </Text>
        </View>
        {!displayActivity.routeId?.startsWith("free-") && (
          <View style={styles.metricRow}>
            <Text style={styles.metricKey}>Distancia restante</Text>
            <Text style={styles.metricValue}>
              {formatKm(displayActivity.remainingDistanceKm)}
            </Text>
          </View>
        )}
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

      {trackPoints.length > 0 && (
        <ExportGpxButton activity={{ ...displayActivity, recordedPoints: trackPoints }} />
      )}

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
              <Text style={styles.checkpointNotes}>
                {displayActivity.completedCheckpoints?.includes(cp.id) ? "Visitada" : "Pendiente"}
                {Number.isFinite(cp.lat) && Number.isFinite(cp.lng) &&
                  ` · ${cp.lat.toFixed(5)}, ${cp.lng.toFixed(5)}`}
              </Text>
              {cp.notes ? (
                <Text style={styles.checkpointNotes}>{cp.notes}</Text>
              ) : null}
              {cp.photoUrl ? (
                <CheckpointPhoto key={cp.photoUrl} reference={cp.photoUrl} name={cp.name} />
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
  content: { alignSelf: "center", width: "100%", maxWidth: 780, padding: 16, paddingBottom: 40, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: {
    flex: 1,
    color: AndeanTheme.colors.ink,
    fontSize: 20,
    fontWeight: "900",
  },
  badge: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 3,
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
  badgeText: { fontSize: 9, fontWeight: "900", letterSpacing: 0.5 },
  badgeTextCompleted: { color: AndeanTheme.colors.successText },
  badgeTextIncomplete: { color: AndeanTheme.colors.inkSecondary },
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
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    marginBottom: 2,
  },
  metricRow: { flexDirection: "row", alignItems: "center" },
  metricKey: { color: AndeanTheme.colors.inkSecondary, fontSize: 14, flex: 1 },
  metricValue: {
    color: AndeanTheme.colors.ink,
    fontSize: 13,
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
    fontSize: 13,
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
    fontSize: 13,
    lineHeight: 15,
  },
  checkpointPhoto: {
    width: "100%",
    height: 196,
    borderRadius: 10,
    backgroundColor: AndeanTheme.colors.background,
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
    fontSize: 13,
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
    fontSize: 13,
    fontWeight: "800",
  },
});
