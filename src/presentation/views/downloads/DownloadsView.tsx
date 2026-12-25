import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, FlatList, StyleSheet, ActivityIndicator } from "react-native";
import {
  Download,
  WifiOff,
  Clock,
  Ruler,
  Trash2,
  RefreshCw,
} from "lucide-react-native";
import type { RouteModel } from "../../../core/domain/types";
import type { OfflineRoute } from "../../../core/domain/offline";
import { formatBytes, isOfflinePackOutdated } from "../../../core/domain/offline";
import { ListOfflineRoutesUseCase } from "../../../core/application/offline/ListOfflineRoutes.usecase";
import { tileCacheDB } from "../../../infrastructure/persistence/tileCacheDB";
import { routeDetailCache } from "../../../infrastructure/persistence/routeDetailCache";
import { routeService } from "../../../infrastructure/database/routeService";
import { AndeanTheme } from "../../theme";
import { Banner } from "../../components/ui";
import { ScreenShell, sheetStyles } from "../../components/layout";
import { DownloadRouteModal } from "../explore/DownloadRouteModal";
import { OfflineRouteDetailView } from "./OfflineRouteDetailView";

interface DownloadsViewProps {
  onBack: () => void;
}

const difficultyLabel: Record<OfflineRoute["difficulty"], string> = {
  facil: "Fácil",
  moderado: "Moderado",
  dificil: "Difícil",
  experto: "Experto",
};

const difficultyColor: Record<OfflineRoute["difficulty"], string> = {
  facil: AndeanTheme.colors.primaryDark,
  moderado: AndeanTheme.colors.amber,
  dificil: AndeanTheme.colors.difficultyHard,
  experto: AndeanTheme.colors.danger,
};

/**
 * HU-04 T12 — Rutas descargadas en el dispositivo.
 * Lectura 100% local (sin red): funciona con Internet apagado.
 * Toca una descarga → detalle offline completo.
 * Capas duales: cabecera en shell oscuro, lista en hoja blanca.
 */
export const DownloadsView: React.FC<DownloadsViewProps> = ({ onBack }) => {
  const [records, setRecords] = useState<OfflineRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [outdatedMap, setOutdatedMap] = useState<
    Record<string, { reason?: string; route: RouteModel }>
  >({});
  const [updatingRoute, setUpdatingRoute] = useState<RouteModel | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const checkForUpdates = useCallback(async (list: OfflineRoute[]) => {
    const next: Record<string, { reason?: string; route: RouteModel }> = {};
    await Promise.allSettled(
      list.map(async (record) => {
        const cached = await routeDetailCache.get(record.routeId).catch(() => null);
        let live: RouteModel | null = null;
        try {
          live = await routeService.getRouteById(record.routeId);
        } catch {
          // Offline / Firestore unreachable: fallback quietly to cached metadata.
        }
        const candidate = live ?? cached;
        if (!candidate) return;
        const status = isOfflinePackOutdated(record, candidate);
        if (status.outdated) {
          next[record.routeId] = { reason: status.reason, route: candidate };
        }
      }),
    );
    if (mountedRef.current) {
      setOutdatedMap(next);
    }
  }, []);

  const loadDownloads = useCallback(async () => {
    setLoading(true);
    try {
      const list = await ListOfflineRoutesUseCase({
        list: () => tileCacheDB.list(),
      });
      setRecords(list);
      void checkForUpdates(list);
    } finally {
      setLoading(false);
    }
  }, [checkForUpdates]);

  const handleConfirmDelete = useCallback(async (routeId: string) => {
    setActionError(null);
    setDeletingId(routeId);
    try {
      await tileCacheDB.deletePack(routeId);
      setRecords((prev) => prev.filter((item) => item.routeId !== routeId));
      setOutdatedMap((prev) => {
        const copy = { ...prev };
        delete copy[routeId];
        return copy;
      });
      setConfirmDeleteId(null);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar la descarga del dispositivo.",
      );
    } finally {
      setDeletingId(null);
    }
  }, []);

  useEffect(() => {
    loadDownloads();
  }, [loadDownloads]);

  if (selectedId) {
    return (
      <OfflineRouteDetailView
        routeId={selectedId}
        onBack={() => setSelectedId(null)}
      />
    );
  }

  return (
    <ScreenShell
      body="none"
      header={
        <>
          <View style={styles.topBar}>
            <Pressable
              onPress={onBack}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Volver al inicio"
            >
              <Text style={styles.link}>Inicio</Text>
            </Pressable>
            <View style={styles.badge}>
              <View style={styles.badgeDot} />
              <Text style={styles.badgeText}>DESCARGAS</Text>
            </View>
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>Rutas descargadas</Text>
            <Text style={styles.session}>
              Se consultan sin Internet desde este dispositivo.
            </Text>
          </View>
        </>
      }
      contentContainerStyle={styles.listContent}
    >
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={AndeanTheme.colors.primaryDark} />
          <Text style={sheetStyles.muted}>Cargando descargas…</Text>
        </View>
      ) : (
        <FlatList
          data={records}
          keyExtractor={(item) => item.routeId}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            actionError ? (
              <View style={styles.errorWrap}>
                <Banner tone="error" message={actionError} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <WifiOff size={40} color={AndeanTheme.colors.fieldIcon} />
              <Banner
                tone="success"
                message="Aún no tienes rutas descargadas. Ve a Explorar → detalle de una ruta → “Descargar ruta”."
              />
            </View>
          }
          renderItem={({ item }) => {
            const outdatedInfo = outdatedMap[item.routeId];
            return (
              <DownloadCard
                record={item}
                onPress={() => setSelectedId(item.routeId)}
                outdatedReason={outdatedInfo?.reason}
                onUpdate={
                  outdatedInfo ? () => setUpdatingRoute(outdatedInfo.route) : undefined
                }
                confirmingDelete={confirmDeleteId === item.routeId}
                deleting={deletingId === item.routeId}
                onRequestDelete={() => {
                  setActionError(null);
                  setConfirmDeleteId(item.routeId);
                }}
                onCancelDelete={() => setConfirmDeleteId(null)}
                onConfirmDelete={() => {
                  void handleConfirmDelete(item.routeId);
                }}
              />
            );
          }}
        />
      )}
      {updatingRoute ? (
        <DownloadRouteModal
          route={updatingRoute}
          visible
          onClose={() => setUpdatingRoute(null)}
          onCompleted={(record) => {
            setOutdatedMap((prev) => {
              const copy = { ...prev };
              delete copy[record.routeId];
              return copy;
            });
            setUpdatingRoute(null);
            void loadDownloads();
          }}
        />
      ) : null}
    </ScreenShell>
  );
};

/** Tarjeta de descarga (colocalizada: un solo uso). Hoja clara. */
const DownloadCard: React.FC<{
  record: OfflineRoute;
  onPress: () => void;
  outdatedReason?: string;
  onUpdate?: () => void;
  confirmingDelete: boolean;
  deleting: boolean;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}> = ({
  record,
  onPress,
  outdatedReason,
  onUpdate,
  confirmingDelete,
  deleting,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}) => {
  const totalPackBytes = record.gpxBytes + record.pmtilesBytes;
  return (
    <View style={styles.card}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.cardBody, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${record.title} sin conexión`}
      >
        <View style={styles.cardHeader}>
          <View style={styles.thumb}>
            <Download size={16} color={AndeanTheme.colors.fieldIcon} />
          </View>
          <View style={styles.titleWrap}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {record.title}
            </Text>
            <Text style={styles.cardRegion} numberOfLines={1}>
              {record.region}
            </Text>
          </View>
          <View style={styles.cardBadge}>
            <Text
              style={[
                styles.cardBadgeText,
                { color: difficultyColor[record.difficulty] },
              ]}
            >
              {difficultyLabel[record.difficulty]}
            </Text>
          </View>
        </View>
        <View style={styles.meta}>
          <View style={styles.metaItem}>
            <Ruler size={12} color={AndeanTheme.colors.fieldIcon} />
            <Text style={styles.metaText}>
              {record.distanceKm.toFixed(1)} km
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Clock size={12} color={AndeanTheme.colors.fieldIcon} />
            <Text style={styles.metaText}>
              {Math.round(record.durationMinutes / 60)} h
            </Text>
          </View>
          <View style={styles.metaItem}>
            <WifiOff size={12} color={AndeanTheme.colors.fieldIcon} />
            <Text style={styles.metaText}>
              {formatBytes(
                totalPackBytes > 0
                  ? totalPackBytes
                  : record.estimatedSizeMB * 1024 * 1024,
              )}
            </Text>
          </View>
          <Text style={styles.cardRoute} numberOfLines={1}>
            {record.startPoint.name} → {record.endPoint.name}
          </Text>
        </View>
      </Pressable>

      {onUpdate ? (
        <View style={styles.updateBadgeRow}>
          <RefreshCw size={12} color={AndeanTheme.colors.amber} />
          <Text style={styles.updateBadgeText} numberOfLines={2}>
            Actualización disponible{outdatedReason ? ` · ${outdatedReason}` : ""}
          </Text>
        </View>
      ) : null}

      {confirmingDelete ? (
        <View style={styles.confirmRow}>
          <Text style={styles.confirmText}>
            ¿Eliminar &ldquo;{record.title}&rdquo; de este dispositivo?
          </Text>
          <View style={styles.confirmActions}>
            <Pressable
              onPress={onCancelDelete}
              disabled={deleting}
              hitSlop={8}
              style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={`Cancelar eliminación de ${record.title}`}
            >
              <Text style={styles.cancelBtnText}>Cancelar</Text>
            </Pressable>
            <Pressable
              onPress={onConfirmDelete}
              disabled={deleting}
              hitSlop={8}
              style={({ pressed }) => [
                styles.confirmDeleteBtn,
                pressed && styles.pressed,
                deleting && styles.disabledBtn,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Confirmar eliminación de ${record.title}`}
            >
              {deleting ? (
                <ActivityIndicator size="small" color={AndeanTheme.colors.white} />
              ) : (
                <Text style={styles.confirmDeleteBtnText}>Eliminar</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.cardActions}>
          {onUpdate ? (
            <Pressable
              onPress={onUpdate}
              hitSlop={8}
              style={({ pressed }) => [styles.updateBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={`Actualizar ${record.title}`}
            >
              <RefreshCw size={14} color={AndeanTheme.colors.primaryDark} />
              <Text style={styles.updateBtnText}>Actualizar</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={onRequestDelete}
            hitSlop={8}
            style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Eliminar ${record.title}`}
          >
            <Trash2 size={14} color={AndeanTheme.colors.errorText} />
            <Text style={styles.deleteBtnText}>Eliminar</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 24,
  },
  link: {
    color: AndeanTheme.colors.primaryLight,
    fontSize: 12,
    fontWeight: "800",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(16, 185, 129, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.2)",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9999,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: AndeanTheme.colors.primary,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: AndeanTheme.colors.primaryLight,
  },
  titleBlock: { gap: 6 },
  title: {
    color: AndeanTheme.colors.white,
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  session: {
    color: AndeanTheme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 32,
  },
  listContent: {
    paddingTop: 0,
    paddingBottom: 0,
    gap: 0,
  },
  list: {
    gap: 10,
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 32,
    flexGrow: 1,
  },
  emptyWrap: { gap: 12, paddingVertical: 24, alignItems: "center" },
  errorWrap: { marginBottom: 4 },
  card: {
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: AndeanTheme.borderRadius.lg,
    padding: AndeanTheme.spacing.md,
    gap: AndeanTheme.spacing.sm,
  },
  cardBody: { gap: AndeanTheme.spacing.sm },
  pressed: { opacity: 0.85 },
  disabledBtn: { opacity: 0.6 },
  cardActions: {
    borderTopWidth: 1,
    borderTopColor: AndeanTheme.colors.fieldBorder,
    paddingTop: AndeanTheme.spacing.sm,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
  },
  updateBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: AndeanTheme.colors.warningSoft,
    borderRadius: AndeanTheme.borderRadius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  updateBadgeText: {
    flex: 1,
    color: AndeanTheme.colors.ink,
    fontSize: 11,
    fontWeight: "700",
  },
  updateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: AndeanTheme.borderRadius.sm,
    backgroundColor: AndeanTheme.colors.successBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.successBorder,
  },
  updateBtnText: {
    color: AndeanTheme.colors.successText,
    fontSize: 11,
    fontWeight: "800",
  },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: AndeanTheme.borderRadius.sm,
    backgroundColor: AndeanTheme.colors.errorBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.errorBorder,
  },
  deleteBtnText: {
    color: AndeanTheme.colors.errorText,
    fontSize: 11,
    fontWeight: "800",
  },
  confirmRow: {
    borderTopWidth: 1,
    borderTopColor: AndeanTheme.colors.errorBorder,
    backgroundColor: AndeanTheme.colors.errorBg,
    borderRadius: AndeanTheme.borderRadius.sm,
    padding: AndeanTheme.spacing.sm,
    gap: AndeanTheme.spacing.sm,
  },
  confirmText: {
    color: AndeanTheme.colors.errorText,
    fontSize: 12,
    fontWeight: "700",
  },
  confirmActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
  },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: AndeanTheme.borderRadius.sm,
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorderStrong,
  },
  cancelBtnText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 11,
    fontWeight: "800",
  },
  confirmDeleteBtn: {
    minWidth: 72,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: AndeanTheme.borderRadius.sm,
    backgroundColor: AndeanTheme.colors.dangerDark,
  },
  confirmDeleteBtnText: {
    color: AndeanTheme.colors.white,
    fontSize: 11,
    fontWeight: "800",
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  titleWrap: { flex: 1 },
  cardTitle: { color: AndeanTheme.colors.ink, fontSize: 14, fontWeight: "800" },
  cardRegion: { color: AndeanTheme.colors.fieldLabel, fontSize: 11 },
  cardBadge: {
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cardBadgeText: { fontSize: 10, fontWeight: "800" },
  meta: { flexDirection: "row", alignItems: "center", gap: 12 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 11,
    fontWeight: "700",
  },
  cardRoute: {
    flex: 1,
    color: AndeanTheme.colors.fieldHint,
    fontSize: 10,
    textAlign: "right",
  },
});
