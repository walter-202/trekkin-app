import { TrailProfile } from "../../components/field/TrailProfile";
import { ActivityMetrics } from "./ActivityMetrics";
import { ExportGpxButton } from "./ExportGpxButton";
import { useActivityMap } from "./useActivityMap";
import React, { useEffect, useState } from "react";
import { ActionSurface, Banner } from "../../components/ui";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import {
  ChevronLeft,
  History,
  Trophy,
  Map as MapIcon,
  Share2,
  Save,
  CheckCircle2,
} from "lucide-react-native";
import { ActivitySyncBanner } from "./ActivitySyncBanner";
import { RouteMap } from "../../components/map/RouteMap";
import { formatDate } from "../../utils/format";
import {
  calculatePaceMinPerKm,
  calculateSpeedKmh,
  calculateElevationDeltaM,
  suggestRouteDifficulty,
} from "../../../core/domain/calculations";
import { usePlanStore } from "../../../infrastructure/persistence/usePlanStore";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import { routeService } from "../../../infrastructure/database/routeService";
import { difficultyLabels } from "../explore/RouteCard";
import { ShareModal } from "../explore/ShareModal";
import { ConfirmActionModal } from "../profile/ConfirmActionModal";
import type { RouteModel, TrekkinActivity } from "../../../core/domain/types";
import { AndeanTheme } from "../../theme";

const MAX_PLAN_WAYPOINTS = 5000;

/**
 * HU-06 / HU-08 / HU-09 — Resumen de la actividad finalizada (COMPLETA / INCOMPLETA),
 * con el recorrido en el mapa, exportación GPX, actualización segura del plan y
 * acceso a compartir si la ruta vinculada está publicada (HU-09).
 */
interface ResultViewProps {
  saved: TrekkinActivity;
  onViewTrack: () => void;
  onGoHistory?: () => void;
  onClose: () => void;
}

export const ResultView: React.FC<ResultViewProps> = ({
  saved: initialSaved,
  onViewTrack,
  onGoHistory,
  onClose,
}) => {
  const storeActivity = useActivityStore((s) =>
    s.activities.find((a) => a.id === initialSaved.id) ??
    (s.lastResult?.id === initialSaved.id ? s.lastResult : null)
  );
  const saved = storeActivity ?? initialSaved;
  const { map } = useActivityMap(saved.routeId);
  const completed = saved.status === "completed";
  const first = saved.recordedPoints[0];
  const last = saved.recordedPoints[saved.recordedPoints.length - 1];
  const elevation = calculateElevationDeltaM(saved.recordedPoints);
  const hasAltitude = saved.recordedPoints.some(
    (p, i, track) =>
      i > 0 && !p.segmentStart && p.altitude != null && track[i - 1].altitude != null,
  );
  const plan = usePlanStore((s) => s.plan);
  const [savingPlan, setSavingPlan] = useState(false);
  const [savedPlanSuccess, setSavedPlanSuccess] = useState(false);
  const [planFeedback, setPlanFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);
  const [confirmPlanUpdate, setConfirmPlanUpdate] = useState(false);
  const [linkedRoute, setLinkedRoute] = useState<RouteModel | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const canUpdatePlan =
    Boolean(plan?.id) &&
    plan?.id === saved.routeId &&
    saved.recordedPoints.length > 0;

  useEffect(() => {
    const routeId = saved.routeId;
    if (!routeId || routeId.startsWith("free-")) {
      setLinkedRoute(null);
      return;
    }
    let active = true;
    void routeService
      .getRouteById(routeId)
      .then((route) => {
        if (active) setLinkedRoute(route);
      })
      .catch(() => {
        if (active) setLinkedRoute(null);
      });
    return () => {
      active = false;
    };
  }, [saved.routeId]);

  const handleUpdatePlannedRoute = async () => {
    if (!plan?.id || plan.id !== saved.routeId) return;
    if (saved.recordedPoints.length > MAX_PLAN_WAYPOINTS) {
      setConfirmPlanUpdate(false);
      setPlanFeedback({
        tone: "error",
        message: `El trazado tiene ${saved.recordedPoints.length} puntos y supera el límite permitido de ${MAX_PLAN_WAYPOINTS} puntos para actualizar la ruta.`,
      });
      return;
    }
    setSavingPlan(true);
    setPlanFeedback(null);
    try {
      const difficulty = suggestRouteDifficulty(
        saved.distanceCoveredKm,
        elevation.gainM,
      );
      await routeService.updateDraft(
        plan.id,
        plan.creatorId,
        plan.remoteUpdatedAt ?? plan.updatedAt,
        {
          waypoints: saved.recordedPoints.map(({ segmentStart, ...point }) => point),
          distanceKm: saved.distanceCoveredKm,
          durationMinutes: Math.max(1, Math.round(saved.durationSeconds / 60)),
          difficulty,
          ...(hasAltitude && { elevationGainM: elevation.gainM }),
          status: "in_review",
          updatedAt: Date.now(),
        },
      );
      setSavedPlanSuccess(true);
      setConfirmPlanUpdate(false);
      setPlanFeedback({
        tone: "success",
        message:
          "Tu ruta planificada se actualizó con los puntos GPS reales y quedó enviada para revisión.",
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Error al actualizar la ruta.";
      setConfirmPlanUpdate(false);
      setPlanFeedback({ tone: "error", message: msg });
    } finally {
      setSavingPlan(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        {completed ? (
          <Trophy size={28} color={AndeanTheme.colors.amber} />
        ) : (
          <MapIcon size={28} color={AndeanTheme.colors.primary} />
        )}
        <Text style={styles.heroTitle}>
          {completed ? "¡Actividad completa!" : "Actividad guardada"}
        </Text>
        <Text style={styles.heroSubtitle}>{saved.routeTitle}</Text>
        <View
          style={[
            styles.statusChip,
            completed ? styles.statusCompleted : styles.statusIncomplete,
          ]}
        >
          <Text
            style={[
              styles.statusText,
              completed
                ? styles.statusTextCompleted
                : styles.statusTextIncomplete,
            ]}
          >
            {completed ? "COMPLETA" : "INCOMPLETA"}
          </Text>
        </View>
      </View>

      <ActivityMetrics distance={saved.distanceCoveredKm} seconds={saved.durationSeconds} points={saved.recordedPoints.length} />
      <ActivitySyncBanner activity={saved} />

      {saved.recordedPoints.length > 0 && <RouteMap
        offlinePackPath={map?.path}
        track={saved.recordedPoints}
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
        fitTo={saved.recordedPoints}
        height={220}
      />}

      <TrailProfile
        points={saved.recordedPoints}
        distance={saved.distanceCoveredKm}
        minutes={saved.durationSeconds / 60}
      />
      <View style={styles.metricsCard}>
        <Text style={styles.metricsLabel}>RESUMEN DEL RECORRIDO</Text>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Velocidad promedio</Text>
          <Text style={styles.metricValue}>
            {calculateSpeedKmh(
              saved.distanceCoveredKm,
              saved.durationSeconds,
            )}{" "}
            km/h
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Ritmo promedio</Text>
          <Text style={styles.metricValue}>
            {calculatePaceMinPerKm(
              saved.distanceCoveredKm,
              saved.durationSeconds,
            )}{" "}
            min/km
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Desnivel estimado</Text>
          <Text style={styles.metricValue}>
            {hasAltitude ? `+${elevation.gainM} / −${elevation.lossM} m` : "Sin datos"}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Dificultad estimada</Text>
          <Text style={styles.metricValue}>
            {difficultyLabels[suggestRouteDifficulty(saved.distanceCoveredKm, elevation.gainM)]}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Paradas visitadas</Text>
          <Text style={styles.metricValue}>
            {saved.completedCheckpoints?.length ?? 0}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Fecha</Text>
          <Text style={styles.metricValue}>{formatDate(saved.createdAt)}</Text>
        </View>
      </View>

      {planFeedback ? (
        <Banner tone={planFeedback.tone} message={planFeedback.message} />
      ) : null}

      {canUpdatePlan ? (
        <ActionSurface
          onPress={() => {
            if (saved.recordedPoints.length > MAX_PLAN_WAYPOINTS) {
              setPlanFeedback({
                tone: "error",
                message: `El trazado tiene ${saved.recordedPoints.length} puntos y supera el límite permitido de ${MAX_PLAN_WAYPOINTS} puntos para actualizar la ruta.`,
              });
              return;
            }
            setConfirmPlanUpdate(true);
          }}
          disabled={savingPlan || savedPlanSuccess}
          style={({ pressed }) => [
            styles.planBtn,
            pressed && styles.pressed,
            savedPlanSuccess && styles.planBtnSuccess,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Guardar trazado en mi ruta planificada"
        >
          {savedPlanSuccess ? (
            <CheckCircle2 size={16} color={AndeanTheme.colors.primaryDark} />
          ) : (
            <Save size={16} color={AndeanTheme.colors.inkSecondary} />
          )}
          <Text style={styles.planBtnText}>
            {savingPlan
              ? "GUARDANDO EN RUTA…"
              : savedPlanSuccess
                ? "RUTA ACTUALIZADA (EN REVISIÓN)"
                : "ACTUALIZAR RUTA PLANIFICADA"}
          </Text>
        </ActionSurface>
      ) : null}

      {linkedRoute?.status === "published" ? (
        <ActionSurface
          onPress={() => setShareOpen(true)}
          style={({ pressed }) => [
            styles.secondaryBtn,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Compartir ruta publicada"
        >
          <Share2 size={16} color={AndeanTheme.colors.primaryDark} />
          <Text style={styles.shareBtnText}>COMPARTIR</Text>
        </ActionSurface>
      ) : (
        <View style={styles.shareNotice}>
          <Text style={styles.shareNoticeText}>
            {saved.recordedPoints.length === 0
              ? "Sin puntos GPS registrados. El recorrido no se puede exportar."
              : saved.routeId?.startsWith("free-")
                ? "Tu grabación está en Mis actividades. Exporta el GPX para compartir el recorrido."
                : "El enlace se habilita al verificar que la ruta está publicada. También puedes exportar el GPX."}
          </Text>
        </View>
      )}

      <ExportGpxButton activity={saved} />

      <ActionSurface
        onPress={onViewTrack}
        style={({ pressed }) => [
          styles.secondaryBtn,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel="Ver recorrido en detalle"
      >
        <MapIcon size={16} color={AndeanTheme.colors.inkSecondary} />
        <Text style={styles.secondaryText}>VER RECORRIDO</Text>
      </ActionSurface>

      {onGoHistory ? (
        <ActionSurface
          onPress={onGoHistory}
          style={({ pressed }) => [
            styles.secondaryBtn,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Ir al historial"
        >
          <History size={16} color={AndeanTheme.colors.inkSecondary} />
          <Text style={styles.secondaryText}>IR AL HISTORIAL</Text>
        </ActionSurface>
      ) : null}

      <ActionSurface
        onPress={onClose}
        style={styles.linkBtn}
        accessibilityRole="button"
      >
        <ChevronLeft size={14} color={AndeanTheme.colors.inkSecondary} />
        <Text style={styles.linkText}>Volver al inicio</Text>
      </ActionSurface>

      <ConfirmActionModal
        visible={confirmPlanUpdate}
        title="Actualizar ruta planificada"
        message={`Se reemplazarán los puntos de "${plan?.title ?? "tu borrador"}" con ${saved.recordedPoints.length} puntos GPS reales y se enviará para revisión.`}
        confirmLabel="Sí, actualizar"
        tone="primary"
        loading={savingPlan}
        onConfirm={handleUpdatePlannedRoute}
        onCancel={() => {
          if (!savingPlan) setConfirmPlanUpdate(false);
        }}
      />

      {shareOpen && linkedRoute?.status === "published" ? (
        <ShareModal route={linkedRoute} onClose={() => setShareOpen(false)} />
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { alignSelf: "center", width: "100%", maxWidth: 780, padding: 16, paddingBottom: 40, gap: 12 },
  hero: {
    alignItems: "center",
    backgroundColor: AndeanTheme.colors.sheet,
    paddingVertical: 6,
    paddingHorizontal: 12,
    gap: 6,
  },
  heroTitle: { color: AndeanTheme.colors.ink, fontSize: 18, fontWeight: "900" },
  heroSubtitle: { textAlign: "center", color: AndeanTheme.colors.inkSecondary, fontSize: 14 },
  statusChip: {
    marginTop: 4,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusCompleted: {
    backgroundColor: AndeanTheme.colors.successBg,
    borderColor: AndeanTheme.colors.successBorder,
  },
  statusIncomplete: {
    backgroundColor: AndeanTheme.colors.field,
    borderColor: AndeanTheme.colors.fieldBorder,
  },
  statusText: { fontSize: 11, fontWeight: "900", letterSpacing: 0.8 },
  statusTextCompleted: { color: AndeanTheme.colors.successText },
  statusTextIncomplete: { color: AndeanTheme.colors.inkSecondary },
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
  metricValue: { color: AndeanTheme.colors.ink, fontSize: 14, fontWeight: "800" },
  planBtn: {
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
  planBtnSuccess: {
    borderColor: AndeanTheme.colors.primaryDark,
  },
  planBtnText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  secondaryBtn: {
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
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  shareBtnText: {
    color: AndeanTheme.colors.successText,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  shareNotice: {
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    padding: 10,
  },
  shareNoticeText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 11,
    lineHeight: 15,
  },
  linkBtn: {
    minHeight: AndeanTheme.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 8,
  },
  linkText: { color: AndeanTheme.colors.inkSecondary, fontSize: 12 },
  pressed: { opacity: 0.8 },
});
