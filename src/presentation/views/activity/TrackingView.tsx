import { ActivityMetrics } from "./ActivityMetrics";
import { GpsDetails } from "./GpsDetails";
import { ConfirmActionModal } from "../profile/ConfirmActionModal";
import { useActivityMap } from "./useActivityMap";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActionSurface, Dialog, FadeSlideIn, RotatingIcon } from "../../components/ui";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
  ActivityIndicator,
  AccessibilityInfo,
  Vibration,
  Platform,
} from "react-native";
import {
  ChevronDown,
  LocateFixed,
  Maximize,
  Pause,
  Play,
  Flag,
  CheckCircle2,
  Circle,
  ListChecks,
  MapPinPlus,
  AlertTriangle,
} from "lucide-react-native";
import type { MapStatus } from "../../components/map/RouteMap";
import { ActivityMap } from "./ActivityMap";
import { MapThemeSelector } from "../../components/map/MapThemeSelector";
import { GetRoutePreviewPointsUseCase } from "../../../core/application/explore/RouteDetailSupport.usecase";
import { DEFAULT_MAP_THEME, type OnlineMapTheme } from "../../../infrastructure/map/mapStyle";
import { routeService } from "../../../infrastructure/database/routeService";
import { routeDetailCache } from "../../../infrastructure/persistence/routeDetailCache";
import type { Coordinates } from "../../../core/domain/types";
import { BackgroundRecording } from "./BackgroundRecording";
import { ForegroundLocationSettings } from "./ForegroundLocationSettings";
import { AddCheckpointModal } from "./AddCheckpointModal";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import { activeElapsedMs, ACTIVITY_CONFIG } from "../../../core/domain/activity";
import {
  accumulatedDistanceKm,
  haversineKm,
  projectOnPolyline,
  remainingDistanceToEndKm,
} from "../../../core/domain/calculations";
import { deviationAlert } from "../../../core/domain/fieldInsights";
import { formatDuration } from "../../utils/format";
import type { FinishActivityResult } from "../../../core/application/activity/FinishActivity.usecase";
import type { PlannedPoint } from "../../../core/domain/plan";
import {
  locationService,
  type LocationAccuracyOptions,
} from "../../../infrastructure/location/locationService";
import { AndeanTheme } from "../../theme";

/**
 * HU-06 — Vista principal del recorrido.
 * Mapa en vivo con trazado oficial + recorrido realizado + posición actual;
 * HUD de DISTANCIA / TIEMPO / RESTANTE en tiempo real; checkpoints con estado;
 * botones PAUSAR / REANUDAR / FINALIZAR (con confirmación).
 */
/**
 * Modo de la vista de seguimiento.
 * - `guide` (default): ruta con destino/checkpoints (HU-06/plan HU-07).
 * - `free`: grabación libre GRABAR RUTA (sin destino ni checkpoints oficiales).
 */
export type TrackingMode = "guide" | "free";

interface TrackingViewProps {
  onFinish: (result: FinishActivityResult) => void;
  /** HU-08: High + 5 m / 2.5 s. HU-06 omite y usa Balanced. */
  watchOptions?: LocationAccuracyOptions;
  /** Modo visual. Default `guide` para no alterar HU-06/HU-07. */
  mode?: TrackingMode;
}

export const TrackingView: React.FC<TrackingViewProps> = ({
  onFinish,
  watchOptions,
  mode = "guide",
}) => {
  const live = useActivityStore((s) => s.live);
  const mapTrack = useActivityStore((s) => s.mapTrack);
  const error = useActivityStore((s) => s.error);
  const finishing = useActivityStore((s) => s.finishing);
  const watching = useActivityStore((s) => Boolean(s.watch));
  const starting = useActivityStore((s) => s.watchStarting);
  const { height } = useWindowDimensions();
  const [showGpsDetails, setShowGpsDetails] = useState(false);

  const [, tick] = useState(0);
  const [visit, setVisit] = useState<{ id: string; name: string } | null>(null);
  const [marking, setMarking] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [checkpointPosition, setCheckpointPosition] = useState<Coordinates | null>(null);
  const [watchAttempted, setWatchAttempted] = useState(false);
  const gpsPending = live?.phase === "in_progress" && !watching && !finishing;
  const gpsWarning = gpsPending && watchAttempted && !starting;

  useEffect(() => {
    const timer = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    // Navigation alone does not stop GPS. Pause, finish and logout own teardown.
    setWatchAttempted(false);
    if (live?.phase !== "in_progress") return;
    let active = true;
    const settled = () => { if (active) setWatchAttempted(true); };
    void useActivityStore.getState().startWatch(watchOptions).then(settled, settled);
    return () => { active = false; };
  }, [live?.id, live?.phase, watchOptions]);

  const [compassHeading, setCompassHeading] = useState<number | undefined>(undefined);
  const headingRef = useRef<number | undefined>(undefined);
  const [mapTheme, setMapTheme] = useState<OnlineMapTheme>(DEFAULT_MAP_THEME);
  const [mapStatus, setMapStatus] = useState<MapStatus>("loading");
  const [followLocation, setFollowLocation] = useState(false);
  const packReady = mapStatus === "offline";
  const [routeTrail, setRouteTrail] = useState<Coordinates[]>([]);
  const mapSource = useActivityMap(mode === "free" ? undefined : live?.route.routeId);

  useEffect(() => {
    if (!watching || live?.phase !== "in_progress") return;
    let watch: { remove: () => void } | null = null;
    let mounted = true;
    void locationService
      .watchHeading((deg) => {
        if (!mounted) return;
        const prev = headingRef.current;
        if (prev != null && Math.abs(deg - prev) < 5) return;
        headingRef.current = deg;
        setCompassHeading(deg);
      })
      .then((sub) => {
        if (!mounted) {
          sub?.remove();
        } else {
          watch = sub;
        }
      });
    return () => {
      mounted = false;
      watch?.remove();
    };
  }, [watching, live?.phase]);

  useEffect(() => {
    if (live?.route.fromDownload || live?.origin === "plan") {
      setRouteTrail([]);
      return;
    }
    const routeId = live?.route?.routeId;
    if (!routeId || mode === "free" || routeId.startsWith("free-")) {
      setRouteTrail([]);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const full = await routeService.getRouteById(routeId);
        if (!active) return;
        if (full) {
          try {
            setRouteTrail(GetRoutePreviewPointsUseCase(full));
            return;
          } catch {
            // Fall through to cache or snapshot waypoints.
          }
        }
      } catch {
        // Offline or network failure: try local route detail cache.
      }
      try {
        const cached = await routeDetailCache.get(routeId);
        if (!active) return;
        if (cached) {
          try {
            setRouteTrail(GetRoutePreviewPointsUseCase(cached));
            return;
          } catch {
            // Fall through to snapshot waypoints.
          }
        }
      } catch {
        // Ignore cache read error.
      }
      if (!active) return;
      const fallback = live?.route?.waypoints ?? [];
      setRouteTrail(fallback.length >= 2 ? fallback : []);
    })();
    return () => {
      active = false;
    };
  }, [live?.origin, live?.route.fromDownload, live?.route?.routeId, live?.route?.waypoints, mode]);

  const officialTrail = useMemo(() => {
    if (!live) return [];
    return mode === "guide" && routeTrail.length >= 2 ? routeTrail : live.route.waypoints;
  }, [live, mode, routeTrail]);

  const routePolyline = useMemo(() => {
    if (!live) return [];
    return [
      ...officialTrail,
      { lat: live.route.endPoint.lat, lng: live.route.endPoint.lng },
    ];
  }, [live, officialTrail]);

  // A checkpoint after resume needs a fresh position from the new segment.
  const awaitingFix = live?.phase === "in_progress" && live.segment?.startIndex === mapTrack.length;
  const lastPoint = awaitingFix ? undefined : live?.recordedPoints[live.recordedPoints.length - 1];

  const deviationMeters = useMemo(() => {
    const isGuided = mode === "guide" && officialTrail.length >= 2;
    if (!isGuided || !lastPoint || routePolyline.length < 2) {
      return 0;
    }
    const proj = projectOnPolyline(lastPoint, routePolyline);
    return Math.round(haversineKm(lastPoint, proj.projection) * 1000);
  }, [lastPoint, mode, officialTrail.length, routePolyline]);

  const [outside, setOutside] = useState(false);
  const active = live?.phase === "in_progress" && watching && !awaitingFix;
  useEffect(() => {
    const next = active && deviationAlert(deviationMeters, outside);
    if (next === outside) return;
    setOutside(next);
    if (active && Platform.OS !== "web") {
      if (next) Vibration.vibrate(400);
      AccessibilityInfo.announceForAccessibility(
        next ? "Estás fuera del trazado. Comprueba tu ubicación." : "De nuevo cerca del trazado.",
      );
    }
  }, [active, deviationMeters, outside]);

  if (!live) return null;

  const canMark = watching && Boolean(lastPoint) && live.phase === "in_progress" && !finishing;
  const currentLocation = lastPoint
    ? {
        lat: lastPoint.lat,
        lng: lastPoint.lng,
        heading: compassHeading,
        name: "Tu posición",
      }
    : undefined;
  const distanceKm =
    live.totalDistanceKm ??
    accumulatedDistanceKm(live.recordedPoints, {
      minDeltaM: ACTIVITY_CONFIG.MIN_GPS_DELTA_M,
      maxJumpM: ACTIVITY_CONFIG.MAX_GPS_JUMP_M,
    });
  const remainingKm = lastPoint
    ? remainingDistanceToEndKm(lastPoint, routePolyline)
    : live.route.distanceKm;
  const elapsedSeconds = Math.round(activeElapsedMs(live) / 1000);
  const mapFitTo =
    mode === "free"
      ? mapTrack.length > 0
        ? mapTrack
        : live.recordedPoints.length > 0
          ? live.recordedPoints
          : live.route.startPoint
            ? [live.route.startPoint]
            : []
      : routePolyline;

  const handlePause = async () => {
    await useActivityStore.getState().pauseActivity();
  };

  const handleResume = async () => {
    await useActivityStore.getState().resumeActivity();
  };

  const handleFinalize = async () => {
    setShowConfirm(false);
    const result = await useActivityStore.getState().finishActivity();
    if (result) onFinish(result);
  };

  const paused = live.phase === "paused";
  const signalColor = paused || gpsPending || !lastPoint
    ? AndeanTheme.colors.warningText
    : AndeanTheme.colors.successText;
  const SignalIcon = paused ? Pause : gpsWarning ? AlertTriangle : LocateFixed;
  const visitedCount = live.completedCheckpoints.length;
  const listedCheckpoints = [...live.route.checkpoints, ...(live.newCheckpoints ?? [])];
  const totalCheckpoints = listedCheckpoints.length;

  return (
    <>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {gpsWarning && (
          <View style={styles.warningBanner}>
            <Text style={styles.warningText}>
              No se pudo activar el GPS (permiso denegado o servicio indisponible). Revísalo
              y reintenta.
            </Text>
            <ForegroundLocationSettings />
            <ActionSurface
              onPress={async () => {
                await useActivityStore.getState().startWatch(watchOptions);
              }}
              style={styles.warningRetry}
              accessibilityRole="button"
              accessibilityLabel="Reintentar activación del GPS"
            >
              <Text style={styles.warningRetryText}>REINTENTAR GPS</Text>
            </ActionSurface>
          </View>
        )}

        <View style={styles.mapBlock}>
          <ActivityMap
            trail={officialTrail}
            track={mapTrack}
            pointsOfInterest={listedCheckpoints}
            start={
              live.route
                ? {
                    lat: live.route.startPoint.lat,
                    lng: live.route.startPoint.lng,
                    name: "Inicio",
                  }
                : undefined
            }
            end={
              mode === "free"
                ? undefined
                : live.route
                  ? {
                      lat: live.route.endPoint.lat,
                      lng: live.route.endPoint.lng,
                      name: "Final",
                    }
                  : undefined
            }
            currentLocation={currentLocation}
            fitTo={followLocation && currentLocation ? [currentLocation] : mapFitTo}
            followUser={followLocation && Boolean(currentLocation)}
            mapTheme={mapTheme}
            source={mapSource}
            onStatus={setMapStatus}
            height={Math.min(310, Math.max(175, height * 0.31))}
            accessibilityLabel={
              mode === "free" ? "Mapa de grabación libre" : "Mapa del recorrido"
            }
          >
            {currentLocation && (
              <ActionSurface
                accessibilityRole="button"
                accessibilityLabel={followLocation ? "Ver recorrido completo" : "Centrar en mi ubicación"}
                accessibilityState={{ selected: followLocation }}
                onPress={() => setFollowLocation(follow => !follow)}
                style={styles.locate}
              >
                {followLocation
                  ? <Maximize size={19} color={AndeanTheme.colors.primaryLight} />
                  : <LocateFixed size={20} color={AndeanTheme.colors.text} />}
              </ActionSurface>
            )}
            <MapThemeSelector
              value={mapTheme}
              onChange={setMapTheme}
              offlinePackActive={packReady}
            />
          </ActivityMap>
        </View>

        <View style={styles.mapLegend}>
          {mode === "guide" && (
            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendIndicator,
                  { backgroundColor: AndeanTheme.colors.primaryLight },
                ]}
              />
              <Text style={styles.legendText}>Ruta guía</Text>
            </View>
          )}
          <View style={styles.legendItem}>
            <View
              style={[
                styles.legendIndicator,
                { backgroundColor: AndeanTheme.colors.trackOrange },
              ]}
            />
            <Text style={styles.legendText}>Tu trazado</Text>
          </View>
          {packReady ? (
            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendBadgeDot,
                  { backgroundColor: AndeanTheme.colors.primary },
                ]}
              />
              <Text style={styles.legendBadgeText}>Mapa local</Text>
            </View>
          ) : (
            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendBadgeDot,
                  { backgroundColor: AndeanTheme.colors.amberLight },
                ]}
              />
              <Text style={[styles.legendBadgeText, mapStatus !== "online" && styles.legendPending]}>
                {mapStatus === "loading" ? "Cargando" : mapStatus === "trace" ? "Solo trazado" : "Mapa en línea"}
              </Text>
            </View>
          )}
        </View>

        <ActivityMetrics
          distance={distanceKm}
          seconds={elapsedSeconds}
          remaining={mode === "guide" ? remainingKm : undefined}
          offRoute={outside}
        />

        <View style={styles.diagBox}>
          <ActionSurface
            accessibilityRole="button"
            accessibilityState={{ expanded: showGpsDetails }}
            onPress={() => setShowGpsDetails((open) => !open)}
            style={({ pressed }) => [styles.detailsToggle, pressed && styles.pressed]}
          >
            <SignalIcon size={17} color={signalColor} />
            <Text style={[styles.gpsTitle, { color: signalColor }]}>
              {finishing ? "Guardando recorrido…" : live.phase === "paused"
                ? "GPS en pausa"
                : gpsPending && !gpsWarning
                  ? "Activando GPS…"
                  : gpsWarning
                    ? "GPS no disponible"
                    : lastPoint
                      ? "Ubicación registrada"
                      : "Esperando señal GPS"}
              {" · "}
              {showGpsDetails ? "Ocultar detalles" : "Ver detalles"}
            </Text>
            <RotatingIcon rotated={showGpsDetails}>
              <ChevronDown size={18} color={signalColor} />
            </RotatingIcon>
          </ActionSurface>
          {showGpsDetails && (
            <FadeSlideIn offset={4} duration={AndeanTheme.motion.feedback}>
              <GpsDetails distance={distanceKm} seconds={elapsedSeconds} track={mapTrack} />
            </FadeSlideIn>
          )}
          {watching && live.phase === "in_progress" && (
            <BackgroundRecording options={watchOptions} />
          )}
        </View>

        {mode === "guide" && outside && (
          <View style={styles.offRouteBanner} accessibilityRole="alert">
            <AlertTriangle size={15} color={AndeanTheme.colors.amber} />
            <Text style={styles.offRouteText}>
              Estás a{" "}
              {deviationMeters >= 1000
                ? `${(deviationMeters / 1000).toFixed(2)} km`
                : `${deviationMeters} m`}{" "}
              del trazado. Comprueba tu ubicación.{" "}
              {deviationMeters > 500 && packReady
                ? "El mapa descargado puede no cubrir tu posición."
                : ""}
            </Text>
          </View>
        )}

        <ActionSurface
          onPress={() => lastPoint && setCheckpointPosition(lastPoint)}
          disabled={!canMark}
          accessibilityState={{ disabled: !canMark }}
          style={({ pressed }) => [styles.checkpointBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Agregar parada en la posición actual"
        >
          <MapPinPlus size={16} color={AndeanTheme.colors.primary} />
          <Text style={styles.checkpointBtnText}>
            {canMark
              ? "AGREGAR PARADA"
              : live.phase === "paused"
                ? "Reanuda para agregar paradas"
                : "Esperando ubicación GPS"}
          </Text>
        </ActionSurface>

        {(mode === "guide" || totalCheckpoints > 0) && (
          <View style={styles.checkpointsCard}>
            <View style={styles.checkpointsHeader}>
              <ListChecks size={14} color={AndeanTheme.colors.accentWarning} />
              <Text style={styles.checkpointsTitle}>
                {mode === "guide"
                  ? `PARADAS (${visitedCount}/${totalCheckpoints})`
                  : `PARADAS (${totalCheckpoints})`}
              </Text>
            </View>
            {totalCheckpoints === 0 ? (
              <Text style={styles.muted}>
                Aún no hay paradas. Agrega una en tu posición actual.
              </Text>
            ) : (
              listedCheckpoints.map((cp) => {
                const visited =
                  mode === "free" || live.completedCheckpoints.includes(cp.id);
                return (
                  <View key={cp.id} style={styles.checkpointRow}>
                    {visited ? (
                      <CheckCircle2 size={16} color={AndeanTheme.colors.primary} />
                    ) : (
                      <Circle size={16} color={AndeanTheme.colors.fieldIcon} />
                    )}
                    <Text
                      style={[
                        styles.checkpointName,
                        visited && styles.checkpointNameVisited,
                      ]}
                    >
                      {cp.name}
                    </Text>
                    {visited || live.phase !== "in_progress" ? (
                      <Text style={[styles.checkpointState, visited && styles.checkpointStateVisited]}>
                        {visited ? "Visitada" : "Pendiente"}
                      </Text>
                    ) : (
                      <ActionSurface
                        accessibilityRole="button"
                        accessibilityLabel={`Marcar ${cp.name} como visitada`}
                        disabled={finishing}
                        onPress={() => setVisit(cp)}
                        style={({pressed}) => [styles.visit, pressed && styles.pressed]}
                      >
                        <Text style={styles.visitText}>Marcar</Text>
                      </ActionSurface>
                    )}
                  </View>
                );
              })
            )}
          </View>
        )}

        {live.phase === "paused" && (
          <View style={styles.pausedBanner}>
            <Text style={styles.pausedText}>
              ACTIVIDAD PAUSADA · el registro GPS está detenido
            </Text>
          </View>
        )}

        {error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}
      </ScrollView>
      <View style={styles.actions}>
        {live.phase === "in_progress" ? (
          <ActionSurface
            onPress={handlePause}
            disabled={finishing}
            style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Pausar actividad"
          >
            <Pause size={16} color={AndeanTheme.colors.inkSecondary} />
            <Text style={styles.secondaryText}>PAUSAR</Text>
          </ActionSurface>
        ) : (
          live.phase === "paused" && (
            <ActionSurface
              onPress={handleResume}
              disabled={finishing}
              style={({ pressed }) => [styles.resumeBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Reanudar actividad"
            >
              <Play size={16} color={AndeanTheme.colors.white} />
              <Text style={styles.resumeText}>REANUDAR</Text>
            </ActionSurface>
          )
        )}

        <ActionSurface
          onPress={() => setShowConfirm(true)}
          disabled={finishing}
          style={({ pressed }) => [
            styles.finishBtn,
            pressed && styles.pressed,
            finishing && styles.finishBtnDisabled,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Finalizar actividad"
        >
          {finishing ? (
            <ActivityIndicator color={AndeanTheme.colors.white} size="small" />
          ) : (
            <>
              <Flag size={16} color={AndeanTheme.colors.white} />
              <Text style={styles.finishText}>FINALIZAR</Text>
            </>
          )}
        </ActionSurface>
      </View>

      <Dialog
        visible={showConfirm}
        transparent
        onRequestClose={() => setShowConfirm(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>¿Deseas finalizar la actividad?</Text>
            <Text style={styles.modalText}>
              {mapTrack.length ? formatDuration(elapsedSeconds) + " · " + distanceKm.toFixed(2) + " km · " + mapTrack.length + " puntos GPS. " : "Aún no hay posiciones GPS. No podrás exportar este recorrido. "}
              Se detendrá el registro GPS y se guardará el recorrido en tu historial.
            </Text>
            <View style={styles.modalActions}>
              <ActionSurface
                onPress={() => setShowConfirm(false)}
                style={({ pressed }) => [styles.modalCancel, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <Text style={styles.modalCancelText}>CANCELAR</Text>
              </ActionSurface>
              <ActionSurface
                onPress={handleFinalize}
                style={({ pressed }) => [styles.modalConfirm, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <Text style={styles.modalConfirmText}>FINALIZAR</Text>
              </ActionSurface>
            </View>
          </View>
        </View>
      </Dialog>

      <ConfirmActionModal
        visible={visit !== null}
        title="¿Visitaste esta parada?"
        message={`Se marcará «${visit?.name ?? ""}» como visitada sin cambiar las posiciones GPS.`}
        confirmLabel="Marcar visita"
        tone="primary"
        loading={marking}
        onCancel={() => setVisit(null)}
        onConfirm={async () => {
          if (!visit || marking) return;
          setMarking(true);
          try {
            await useActivityStore.getState().visitStop(live.id, visit.id);
          } finally {
            setMarking(false);
            setVisit(null);
          }
        }}
      />

      <AddCheckpointModal
        key={live.userId + ":" + live.id}
        activityId={live.id}
        userId={live.userId}
        position={checkpointPosition}
        onClose={() => setCheckpointPosition(null)}
        onSubmit={(input) => useActivityStore.getState().addCheckpoint(input, live.id)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { alignSelf: "center", width: "100%", maxWidth: 780, padding: 16, paddingBottom: 16, gap: 12 },
  mapBlock: {
    borderRadius: AndeanTheme.borderRadius.lg,
    overflow: "hidden",
  },
  locate: {
    position: "absolute",
    top: 10,
    left: 10,
    width: AndeanTheme.touchTarget,
    height: AndeanTheme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: AndeanTheme.colors.overlay,
    borderRadius: AndeanTheme.borderRadius.full,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.border,
  },
  warningBanner: {
    backgroundColor: AndeanTheme.colors.warningBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.warningBorder,
    borderRadius: 12,
    padding: 10,
  },
  warningText: {
    color: AndeanTheme.colors.warningText,
    fontSize: 11,
    lineHeight: 15,
  },
  warningRetry: {
    minHeight: AndeanTheme.touchTarget,
    justifyContent: "center",
    marginTop: 6,
    alignSelf: "flex-start",
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  warningRetryText: {
    color: AndeanTheme.colors.ink,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  detailsToggle: { minHeight: AndeanTheme.touchTarget, flexDirection: "row", alignItems: "center", gap: AndeanTheme.spacing.sm },
  diagBox: {
    minHeight: AndeanTheme.touchTarget,
    justifyContent: "center",
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingBottom: 10,
    gap: 2,
  },
  gpsTitle: { flex: 1, fontSize: AndeanTheme.typography.sizes.sm, fontWeight: "700" },
  checkpointsCard: {
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  checkpointsHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 2,
  },
  checkpointsTitle: {
    color: AndeanTheme.colors.fieldHint,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
  },
  visit: { minHeight: AndeanTheme.touchTarget, paddingHorizontal: 12, alignItems: "center", justifyContent: "center",
    borderRadius: 12, backgroundColor: AndeanTheme.colors.successBg },
  visitText: { color: AndeanTheme.colors.cta, fontSize: 13, fontWeight: "800" },
  checkpointRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  checkpointName: {
    flex: 1,
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 14,
  },
  checkpointNameVisited: { color: AndeanTheme.colors.ink },
  checkpointState: {
    color: AndeanTheme.colors.fieldHint,
    fontSize: 12,
    fontWeight: "800",
  },
  checkpointStateVisited: { color: AndeanTheme.colors.successText },
  pausedBanner: {
    backgroundColor: "rgba(245,158,11,0.12)",
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.35)",
    borderRadius: 12,
    padding: 10,
  },
  pausedText: {
    color: AndeanTheme.colors.warningText,
    fontSize: 12,
    fontWeight: "800",
    textAlign: "center",
  },
  errorBanner: {
    backgroundColor: AndeanTheme.colors.errorBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.errorBorder,
    borderRadius: 12,
    padding: 10,
  },
  errorText: {
    color: AndeanTheme.colors.errorText,
    fontSize: 11,
    lineHeight: 15,
  },
  actions: {
    alignSelf: "center", width: "100%", maxWidth: 780,
    flexDirection: "row",
    gap: 8,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: AndeanTheme.colors.fieldBorder,
    backgroundColor: AndeanTheme.colors.sheet,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 14,
    paddingVertical: 14,
  },
  secondaryText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  resumeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.cta,
    borderRadius: 14,
    paddingVertical: 14,
  },
  resumeText: {
    color: AndeanTheme.colors.white,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  finishBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.dangerDark,
    borderRadius: 14,
    paddingVertical: 14,
  },
  finishBtnDisabled: { opacity: 0.5 },
  finishText: {
    color: AndeanTheme.colors.white,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    width: "100%",
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 20,
    padding: 20,
    gap: 10,
  },
  modalTitle: {
    color: AndeanTheme.colors.ink,
    fontSize: 16,
    fontWeight: "900",
  },
  modalText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 8 },
  modalCancel: {
    minHeight: AndeanTheme.touchTarget,
    justifyContent: "center",
    flex: 1,
    alignItems: "center",
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 14,
    paddingVertical: 12,
  },
  modalCancelText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 11,
    fontWeight: "800",
  },
  modalConfirm: {
    minHeight: AndeanTheme.touchTarget,
    justifyContent: "center",
    flex: 1,
    alignItems: "center",
    backgroundColor: AndeanTheme.colors.dangerDark,
    borderRadius: 14,
    paddingVertical: 12,
  },
  modalConfirmText: {
    color: AndeanTheme.colors.white,
    fontSize: 11,
    fontWeight: "800",
  },
  pressed: { opacity: 0.8 },
  muted: { color: AndeanTheme.colors.fieldHint, fontSize: 11 },
  checkpointBtn: {
    minHeight: AndeanTheme.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 14,
    paddingVertical: 12,
  },
  checkpointBtnText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  mapLegend: {
    flexWrap: "wrap",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: AndeanTheme.colors.field,
    borderRadius: 8,
    alignSelf: "center",
    marginTop: -8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendIndicator: {
    width: 14,
    height: 4,
    borderRadius: 2,
  },
  legendBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 10,
    fontWeight: "700",
  },
  legendBadgeText: {
    color: AndeanTheme.colors.successText,
    fontSize: 12,
    fontWeight: "800",
  },
  legendPending: { color: AndeanTheme.colors.warningText },
  offRouteBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(245, 158, 11, 0.12)",
    borderWidth: 1,
    borderColor: AndeanTheme.colors.amber,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  offRouteText: {
    color: AndeanTheme.colors.warningText,
    fontSize: 12,
    fontWeight: "700",
    flex: 1,
  },
});
