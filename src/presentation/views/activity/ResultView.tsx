import React, { useEffect, useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView } from "react-native";
import {
  ChevronLeft,
  History,
  Trophy,
  Map as MapIcon,
  Share2,
  Save,
  CheckCircle2,
} from "lucide-react-native";
import { TrekMap } from "../../components/map/TrekMap";
import { formatDuration, formatKm, formatDate } from "../../utils/format";
import {
  calculatePaceMinPerKm,
  calculateSpeedKmh,
  calculateElevationDeltaM,
  suggestRouteDifficulty,
} from "../../../core/domain/calculations";
import { ExportTrackFileUseCase } from "../../../core/application/activity/ExportTrackFile.usecase";
import { shareService } from "../../../infrastructure/share/shareService";
import { usePlanStore } from "../../../infrastructure/persistence/usePlanStore";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import { routeService } from "../../../infrastructure/database/routeService";
import { ShareModal } from "../explore/ShareModal";
import { ConfirmActionModal } from "../profile/ConfirmActionModal";
import type { RouteModel, TrekkinActivity } from "../../../core/domain/types";
import { AndeanTheme } from "../../theme";
import { Banner, Button } from "../../components/ui";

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
  const completed = saved.status === "completed";
  const first = saved.recordedPoints[0];
  const last = saved.recordedPoints[saved.recordedPoints.length - 1];
  const elevation = calculateElevationDeltaM(saved.recordedPoints);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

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
        message: `El trazado tiene ${saved.recordedPoints.length} puntos y supera el límite permitido de ${MAX_PLAN_WAYPOINTS} waypoints para Firestore.`,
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
      await routeService.updateRoute(plan.id, {
        waypoints: saved.recordedPoints,
        distanceKm: saved.distanceCoveredKm,
        durationMinutes: Math.max(1, Math.round(saved.durationSeconds / 60)),
        difficulty,
        status: "in_review",
        updatedAt: Date.now(),
      });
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

  const handleExportGpx = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const file = ExportTrackFileUseCase(saved);
      await shareService.shareGpxFile(file.fileName, file.content);
    } catch (err: unknown) {
      setExportError(
        err instanceof Error ? err.message : "No se pudo exportar el GPX.",
      );
    } finally {
      setExporting(false);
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

      {saved.isSynced ? (
        <View style={styles.syncSuccessBanner}>
          <CheckCircle2 size={15} color={AndeanTheme.colors.primaryDark} />
          <Text style={styles.syncSuccessText}>
            Recorrido guardado y sincronizado en la nube
          </Text>
        </View>
      ) : (
        <View style={styles.syncBanner}>
          <Text style={styles.syncText}>
            Guardado en el dispositivo. Se sincronizará en la nube automáticamente cuando haya conexión.
          </Text>
        </View>
      )}

      <TrekMap
        trail={saved.recordedPoints}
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
      />

      <View style={styles.metricsCard}>
        <Text style={styles.metricsLabel}>RESUMEN DEL RECORRIDO</Text>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Distancia recorrida</Text>
          <Text style={styles.metricValue}>
            {formatKm(saved.distanceCoveredKm)}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Duración activa</Text>
          <Text style={styles.metricValue}>
            {formatDuration(saved.durationSeconds)}
          </Text>
        </View>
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
            +{elevation.gainM} / −{elevation.lossM} m
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Dificultad estimada</Text>
          <Text style={styles.metricValue}>
            {suggestRouteDifficulty(
              saved.distanceCoveredKm,
              elevation.gainM,
            ).toUpperCase()}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Paradas visitadas</Text>
          <Text style={styles.metricValue}>
            {saved.completedCheckpoints?.length ?? 0}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Puntos registrados</Text>
          <Text style={styles.metricValue}>{saved.recordedPoints.length}</Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricKey}>Fecha</Text>
          <Text style={styles.metricValue}>{formatDate(saved.createdAt)}</Text>
        </View>
      </View>

      {exportError ? <Banner tone="error" message={exportError} /> : null}
      {planFeedback ? (
        <Banner tone={planFeedback.tone} message={planFeedback.message} />
      ) : null}

      {canUpdatePlan ? (
        <Pressable
          onPress={() => {
            if (saved.recordedPoints.length > MAX_PLAN_WAYPOINTS) {
              setPlanFeedback({
                tone: "error",
                message: `El trazado tiene ${saved.recordedPoints.length} puntos y supera el límite permitido de ${MAX_PLAN_WAYPOINTS} waypoints para Firestore.`,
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
        </Pressable>
      ) : null}

      {linkedRoute?.status === "published" ? (
        <Pressable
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
        </Pressable>
      ) : (
        <View style={styles.shareNotice}>
          <Text style={styles.shareNoticeText}>
            Esta ruta aún está en borrador o sin publicar. Cuando se publique
            podrás compartir su enlace público (HU-09).
          </Text>
        </View>
      )}

      <Button
        title={exporting ? "EXPORTANDO…" : "EXPORTAR GPX"}
        onPress={handleExportGpx}
        loading={exporting}
        disabled={saved.recordedPoints.length === 0}
        icon={<Share2 size={16} color={AndeanTheme.colors.white} />}
        accessibilityLabel="Exportar recorrido GPX"
      />

      <Pressable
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
      </Pressable>

      {onGoHistory ? (
        <Pressable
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
        </Pressable>
      ) : null}

      <Pressable
        onPress={onClose}
        style={styles.linkBtn}
        accessibilityRole="button"
      >
        <ChevronLeft size={14} color={AndeanTheme.colors.inkSecondary} />
        <Text style={styles.linkText}>Volver al inicio</Text>
      </Pressable>

      <ConfirmActionModal
        visible={confirmPlanUpdate}
        title="Actualizar ruta planificada"
        message={`Se reemplazarán los waypoints de "${plan?.title ?? "tu borrador"}" con ${saved.recordedPoints.length} puntos GPS reales y se enviará para revisión.`}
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
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  hero: {
    alignItems: "center",
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 16,
    paddingVertical: 20,
    gap: 6,
  },
  heroTitle: { color: AndeanTheme.colors.ink, fontSize: 18, fontWeight: "900" },
  heroSubtitle: { color: AndeanTheme.colors.inkSecondary, fontSize: 12 },
  statusChip: {
    marginTop: 4,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusCompleted: {
    backgroundColor: "rgba(245,158,11,0.15)",
    borderColor: "rgba(245,158,11,0.4)",
  },
  statusIncomplete: {
    backgroundColor: AndeanTheme.colors.field,
    borderColor: AndeanTheme.colors.fieldBorder,
  },
  statusText: { fontSize: 11, fontWeight: "900", letterSpacing: 0.8 },
  statusTextCompleted: { color: AndeanTheme.colors.amber },
  statusTextIncomplete: { color: AndeanTheme.colors.inkSecondary },
  syncBanner: {
    backgroundColor: "rgba(250,204,21,0.12)",
    borderWidth: 1,
    borderColor: "rgba(250,204,21,0.35)",
    borderRadius: 12,
    padding: 10,
  },
  syncText: { color: AndeanTheme.colors.amber, fontSize: 11, lineHeight: 15 },
  syncSuccessBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.successBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.successBorder,
    borderRadius: 12,
    padding: 10,
  },
  syncSuccessText: {
    color: AndeanTheme.colors.successText,
    fontSize: 11,
    fontWeight: "700",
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
  metricValue: { color: AndeanTheme.colors.ink, fontSize: 12, fontWeight: "800" },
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
    fontSize: 12,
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
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  shareBtnText: {
    color: AndeanTheme.colors.primaryDark,
    fontSize: 12,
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 8,
  },
  linkText: { color: AndeanTheme.colors.inkSecondary, fontSize: 12 },
  pressed: { opacity: 0.8 },
});
