import { isFreeSavedActivity } from "../../../core/domain/activity";
import { RepeatRouteButton } from "./RepeatRouteButton";
import { TrailProfile } from "../../components/field/TrailProfile";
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
  useWindowDimensions,
} from "react-native";
import {
  CalendarDays,
  Clock3,
  CloudOff,
  LocateFixed,
  MapPin,
  Route,
} from "lucide-react-native";
import {
  photoService,
  type PhotoResult,
} from "../../../infrastructure/media/photoService";
import { ActivitySyncBanner } from "./ActivitySyncBanner";
import { ActivityMap } from "./ActivityMap";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import { DownloadActivityGpxUseCase } from "../../../core/application/activity/activityGpx";
import { parseGPX } from "../../../core/domain/trackFormats";
import { formatDuration, formatKm, formatDate } from "../../utils/format";
import type { Coordinates, TrekkinActivity } from "../../../core/domain/types";
import { AndeanTheme } from "../../theme";
import { Banner, Button, FadeSlideIn } from "../../components/ui";
import { formatCheckpointCategory } from "../explore/CheckpointTimeline";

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
  onRepeatReady: () => void;
}

function CheckpointPhoto({
  reference,
  name,
}: {
  reference: string;
  name: string;
}) {
  const [uri, setUri] = useState<string | null>();
  useEffect(() => {
    let active = true;
    let photo: PhotoResult | null = null;
    void photoService
      .open(reference)
      .then((result) => {
        if (!active) {
          result?.release?.();
          return;
        }
        photo = result;
        setUri(result?.uri ?? null);
      })
      .catch(() => {
        if (active) setUri(null);
      });
    return () => {
      active = false;
      photo?.release?.();
    };
  }, [reference]);

  if (uri === undefined)
    return <ActivityIndicator color={AndeanTheme.colors.primaryDark} />;
  if (!uri)
    return (
      <Text style={styles.checkpointNotes}>
        Foto no disponible en este dispositivo.
      </Text>
    );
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
  onRepeatReady,
  onBack,
}) => {
  const { width, fontScale } = useWindowDimensions();
  const wide = width / fontScale >= 840;
  const desktop = width / fontScale >= 1100;
  const { currentUser } = useAuth();
  const error = useActivityStore((s) => s.error);

  const [activity, setActivity] = useState<TrekkinActivity | null>(
    initialActivity ?? null,
  );
  const [loading, setLoading] = useState(initialActivity ? false : true);
  const [remotePoints, setRemotePoints] = useState<Coordinates[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [gpxError, setGpxError] = useState<string | null>(null);

  const storeActivity = useActivityStore((s) =>
    activity
      ? (s.activities.find((a) => a.id === activity.id) ??
        (s.lastResult?.id === activity.id ? s.lastResult : null))
      : null,
  );
  const displayActivity = storeActivity ?? activity;
  const mapSource = useActivityMap(displayActivity?.routeId);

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
        if (
          displayActivity.gpx?.byteSize &&
          bytes.byteLength !== displayActivity.gpx.byteSize
        ) {
          throw new Error("El GPX recibido está incompleto.");
        }
        const xml = new TextDecoder().decode(bytes);
        const parsed = parseGPX(xml);
        if (!parsed.points.length) throw new Error("GPX sin trazado.");
        setRemotePoints(parsed.points);
      } catch {
        if (!active) return;
        setGpxError(
          "No se pudo recuperar el trazado GPX completo. Verifica tu conexión y vuelve a intentarlo.",
        );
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
        {id && currentUser && (
          <Button
            title="Reintentar"
            variant="outline-green"
            onPress={() => setAttempt((n) => n + 1)}
          />
        )}
        <Pressable
          onPress={onBack}
          style={styles.retryBtn}
          accessibilityRole="button"
        >
          <Text style={styles.retryText}>Volver</Text>
        </Pressable>
      </View>
    );
  }

  const completed = displayActivity.status === "completed";
  const trackPoints =
    displayActivity.recordedPoints.length > 0
      ? displayActivity.recordedPoints
      : (remotePoints ?? []);
  const gpxLoading = displayActivity.gpx?.status === "uploaded" && !trackPoints.length && !gpxError;
  const checkpoints = displayActivity.checkpoints ?? [];
  const first = trackPoints[0];
  const last = trackPoints[trackPoints.length - 1];
  const isFree = isFreeSavedActivity(displayActivity);

  const metricsRows = [
    {
      Icon: Route,
      label: "Distancia recorrida",
      value: formatKm(displayActivity.distanceCoveredKm),
    },
    ...(!isFree
      ? [
          {
            Icon: LocateFixed,
            label: "Distancia restante",
            value: formatKm(displayActivity.remainingDistanceKm),
          },
        ]
      : []),
    {
      Icon: Clock3,
      label: "Duración",
      value: formatDuration(displayActivity.durationSeconds),
    },
    {
      Icon: MapPin,
      label: "Puntos registrados",
      value: String(trackPoints.length),
    },
    {
      Icon: CalendarDays,
      label: "Fecha",
      value: formatDate(displayActivity.createdAt),
    },
  ];

  const mapAndTrackBlock = (
    <View style={styles.columnStack}>
      <ActivitySyncBanner
        activity={displayActivity}
        downloadedPoints={remotePoints?.length}
      />

      {gpxLoading ? (
        <View style={styles.gpxStatus}>
          <ActivityIndicator color={AndeanTheme.colors.primary} size="small" />
          <Text style={styles.muted}>Cargando trazado GPX…</Text>
        </View>
      ) : null}

      {gpxError && (
        <>
          <Banner tone="error" message={gpxError} />
          <Button
            title="Reintentar descarga del recorrido"
            variant="outline-green"
            onPress={() => setAttempt((n) => n + 1)}
          />
        </>
      )}
      {!gpxError && !gpxLoading && !trackPoints.length && (
        <Text style={styles.muted}>
          Esta actividad no tiene puntos GPS disponibles para mostrar en el
          mapa.
        </Text>
      )}
      {trackPoints.length > 0 && (
        <ActivityMap
          source={mapSource}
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
          height={desktop ? 380 : wide ? 340 : 260}
        />
      )}
    </View>
  );

  const metricsAndActions = (
    <View style={styles.columnStack}>
      <View style={styles.metricsCard}>
        <Text style={styles.cardHeading}>Resumen del recorrido</Text>
        <View style={styles.metricList}>
          {metricsRows.map(({ Icon, label, value }, index) => (
            <View
              key={label}
              style={[styles.metricRow, index > 0 && styles.metricRowBorder]}
            >
              <View style={styles.metricLeft}>
                <Icon size={15} color={AndeanTheme.colors.focus} />
                <Text style={styles.metricKey}>{label}</Text>
              </View>
              <Text style={styles.metricValue}>{value}</Text>
            </View>
          ))}
        </View>
      </View>

      {trackPoints.length > 0 && (
        <TrailProfile
          points={trackPoints}
          distance={displayActivity.distanceCoveredKm}
          minutes={displayActivity.durationSeconds / 60}
        />
      )}
      <RepeatRouteButton
        key={displayActivity.id}
        activity={displayActivity}
        track={trackPoints}
        onReady={onRepeatReady}
      />
      {trackPoints.length > 0 && (
        <ExportGpxButton
          activity={{ ...displayActivity, recordedPoints: trackPoints }}
        />
      )}
    </View>
  );

  const checkpointsBlock =
    checkpoints.length > 0 ? (
      <View style={styles.checkpointsCard}>
        <View style={styles.sectionHead}>
          <Text style={styles.cardHeading}>Paradas registradas</Text>
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>{checkpoints.length}</Text>
          </View>
        </View>
        {checkpoints.map((cp) => (
          <View key={cp.id} style={styles.checkpointItem}>
            <View style={styles.checkpointHeader}>
              <MapPin size={15} color={AndeanTheme.colors.primaryDark} />
              <Text style={styles.checkpointName}>{cp.name}</Text>
              <View style={styles.categoryPill}>
                <Text style={styles.checkpointCategory}>
                  {formatCheckpointCategory(cp.category)}
                </Text>
              </View>
            </View>
            <Text style={styles.checkpointMeta}>
              {displayActivity.completedCheckpoints?.includes(cp.id)
                ? "Visitada"
                : "Pendiente"}
              {Number.isFinite(cp.lat) &&
                Number.isFinite(cp.lng) &&
                ` · ${cp.lat.toFixed(5)}, ${cp.lng.toFixed(5)}`}
            </Text>
            {cp.notes ? (
              <Text style={styles.checkpointNotes}>{cp.notes}</Text>
            ) : null}
            {cp.photoUrl ? (
              <CheckpointPhoto
                key={cp.photoUrl}
                reference={cp.photoUrl}
                name={cp.name}
              />
            ) : null}
          </View>
        ))}
      </View>
    ) : null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <FadeSlideIn duration={200} offset={8} style={styles.inner}>
        <View style={styles.head}>
          <Text style={[styles.title, wide && styles.titleWide]}>
            {displayActivity.routeTitle}
          </Text>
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
              {completed ? "Completa" : "Incompleta"}
            </Text>
          </View>
        </View>

        {wide ? (
          <View style={styles.twoCol}>
            <View style={styles.mainCol}>
              {mapAndTrackBlock}
              {checkpointsBlock}
            </View>
            <View style={[styles.sideCol, desktop && styles.sideColDesktop]}>
              {metricsAndActions}
            </View>
          </View>
        ) : (
          <View style={styles.columnStack}>
            {mapAndTrackBlock}
            {metricsAndActions}
            {checkpointsBlock}
          </View>
        )}
      </FadeSlideIn>
    </ScrollView>
  );
};

const {
  colors,
  spacing,
  borderRadius,
  typography: { sizes },
} = AndeanTheme;

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 1120,
    padding: spacing.lg,
    paddingBottom: 40,
  },
  inner: { gap: spacing.lg },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  title: {
    flex: 1,
    color: colors.ink,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  titleWide: {
    fontSize: 26,
    letterSpacing: -0.5,
  },
  badge: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
  },
  badgeCompleted: {
    backgroundColor: colors.successBg,
    borderColor: colors.successBorder,
  },
  badgeIncomplete: {
    backgroundColor: colors.field,
    borderColor: colors.fieldBorder,
  },
  badgeText: { fontSize: 12, fontWeight: "700" },
  badgeTextCompleted: { color: colors.successText },
  badgeTextIncomplete: { color: colors.inkSecondary },
  twoCol: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 24,
  },
  mainCol: {
    flex: 1,
    minWidth: 0,
    gap: spacing.lg,
  },
  sideCol: {
    width: 332,
    flexShrink: 0,
  },
  sideColDesktop: {
    width: 368,
  },
  columnStack: {
    gap: spacing.md,
  },
  gpxStatus: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 4,
  },
  metricsCard: {
    backgroundColor: colors.sheet,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 1,
  },
  cardHeading: {
    color: colors.ink,
    fontSize: sizes.md,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  countBadge: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    borderRadius: borderRadius.full,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  countBadgeText: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.inkSecondary,
    fontVariant: ["tabular-nums"],
  },
  metricList: { gap: 0 },
  metricRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    gap: spacing.sm,
  },
  metricRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.fieldBorder,
  },
  metricLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  metricKey: { color: colors.inkSecondary, fontSize: 14 },
  metricValue: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  checkpointsCard: {
    backgroundColor: colors.sheet,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  checkpointItem: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    gap: 6,
  },
  checkpointHeader: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  checkpointName: {
    flex: 1,
    color: colors.ink,
    fontSize: 14,
    fontWeight: "800",
  },
  categoryPill: {
    backgroundColor: colors.sheet,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    borderRadius: borderRadius.full,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  checkpointCategory: {
    color: colors.fieldLabel,
    fontSize: 12,
    fontWeight: "700",
  },
  checkpointMeta: {
    color: colors.fieldHint,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  checkpointNotes: {
    color: colors.inkSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  checkpointPhoto: {
    width: "100%",
    height: 220,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.background,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 24,
  },
  muted: {
    color: colors.inkSecondary,
    fontSize: 13,
    textAlign: "center",
  },
  retryBtn: {
    marginTop: 6,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  retryText: {
    color: colors.inkSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
});
