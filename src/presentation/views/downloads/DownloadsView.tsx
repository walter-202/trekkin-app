import { TrailThumbnail } from "../explore/RouteArtwork";
import { formatDurationMinutes } from "../../utils/format";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import {
  WifiOff,
  Clock,
  Ruler,
  Trash2,
  RefreshCw,
  ArrowUpRight,
} from "lucide-react-native";
import type { RouteModel } from "../../../core/domain/types";
import type { OfflineRoute } from "../../../core/domain/offline";
import {
  formatBytes,
  isOfflinePackOutdated,
} from "../../../core/domain/offline";
import { ListOfflineRoutesUseCase } from "../../../core/application/offline/ListOfflineRoutes.usecase";
import {
  supportsOfflineFiles,
  canCheckOfflineUpdates,
  tileCacheDB,
} from "../../../infrastructure/persistence/tileCacheDB";
import { routeDetailCache } from "../../../infrastructure/persistence/routeDetailCache";
import { routeService } from "../../../infrastructure/database/routeService";
import { AndeanTheme } from "../../theme";
import { Banner, Button } from "../../components/ui";
import { ScreenShell, sheetStyles } from "../../components/layout";
import { DownloadRouteModal } from "../explore/DownloadRouteModal";
import { OfflineRouteDetailView } from "./OfflineRouteDetailView";

interface DownloadsViewProps {
  onDetailChange?: (open: boolean) => void;
  onBack: () => void;
  onStart?: (pack: OfflineRoute) => void;
}

const difficultyLabel: Record<OfflineRoute["difficulty"], string> = {
  facil: "Fácil",
  moderado: "Moderado",
  dificil: "Difícil",
  experto: "Experto",
};

const difficultyColor: Record<OfflineRoute["difficulty"], string> = {
  facil: AndeanTheme.colors.successText,
  moderado: AndeanTheme.colors.warningText,
  dificil: AndeanTheme.colors.errorText,
  experto: AndeanTheme.colors.errorText,
};

/**
 * HU-04 T12 — Rutas descargadas en el dispositivo.
 * Lectura 100% local (sin red): funciona con Internet apagado.
 * Toca una descarga → detalle offline completo.
 * Capas duales: cabecera en shell oscuro, lista en hoja blanca.
 */
export const DownloadsView: React.FC<DownloadsViewProps> = ({
  onBack,
  onStart,
  onDetailChange,
}) => {
  const { width, fontScale } = useWindowDimensions();
  const columns = width / fontScale >= 760 ? 2 : 1;
  const [records, setRecords] = useState<OfflineRoute[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => {
    onDetailChange?.(!!selectedId);
    return () => onDetailChange?.(false);
  }, [selectedId, onDetailChange]);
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
        const cached = await routeDetailCache
          .get(record.routeId)
          .catch(() => null);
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
    setLoadFailed(false);
    try {
      const list = await ListOfflineRoutesUseCase({
        list: () => tileCacheDB.list(),
      });
      if (!mountedRef.current) return;
      setRecords(list);
      if (canCheckOfflineUpdates()) void checkForUpdates(list);
    } catch {
      if (mountedRef.current) setLoadFailed(true);
    } finally {
      if (mountedRef.current) setLoading(false);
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
        onStart={onStart}
        onBack={() => setSelectedId(null)}
      />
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
              onPress={onBack}
              style={{
                minHeight: AndeanTheme.touchTarget,
                minWidth: AndeanTheme.touchTarget,
                justifyContent: "center",
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Volver al inicio"
            >
              <Text style={styles.link}>Inicio</Text>
            </Pressable>
            <View style={styles.badge}>
              <View style={styles.badgeDot} />
              <Text style={styles.badgeText}>Descargas</Text>
            </View>
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>Rutas descargadas</Text>
            <Text style={styles.session}>
              {supportsOfflineFiles
                ? "Se consultan sin internet desde este dispositivo."
                : "Los mapas se guardan en la app móvil."}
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
      ) : loadFailed ? (
        <View style={styles.emptyWrap}>
          <Banner
            tone="error"
            message="No se pudieron leer las descargas de este dispositivo."
          />
          <Button title="Reintentar" onPress={loadDownloads} />
        </View>
      ) : (
        <FlatList
          key={columns}
          numColumns={columns}
          columnWrapperStyle={columns > 1 ? styles.columns : undefined}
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
              <View style={styles.emptyIconBox}>
                <WifiOff size={34} color={AndeanTheme.colors.cta} />
              </View>
              <Text style={styles.emptyTitle} accessibilityRole="header">
                {supportsOfflineFiles
                  ? "Aún no hay descargas"
                  : "Descargas en Android y iOS"}
              </Text>
              <Text style={styles.emptyText}>
                {supportsOfflineFiles
                  ? "Abre una ruta en el catálogo. Si tiene un mapa disponible, inicia sesión y pulsa «Descargar» antes de salir."
                  : "En la web necesitas internet para ver el mapa. Antes de salir, abre la ruta en tu teléfono y comprueba si permite descargarla."}
              </Text>
              <View style={styles.emptyCta}>
                <Button title="Explorar rutas" onPress={onBack} />
              </View>
            </View>
          }
          renderItem={({ item }) => {
            const outdatedInfo = outdatedMap[item.routeId];
            return (
              <View style={columns > 1 ? styles.half : undefined}>
                <DownloadCard
                  record={item}
                  onPress={() => setSelectedId(item.routeId)}
                  outdatedReason={outdatedInfo?.reason}
                  onUpdate={
                    outdatedInfo
                      ? () => setUpdatingRoute(outdatedInfo.route)
                      : undefined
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
              </View>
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
  const [hovered, setHovered] = useState(false);
  const totalPackBytes = record.gpxBytes + record.pmtilesBytes;
  return (
    <View style={[styles.card, hovered && styles.cardHover]}>
      <Pressable
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onPress={onPress}
        style={({ pressed }) => [styles.cardBody, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${record.title} sin conexión`}
      >
        <View style={styles.cardHeader}>
          <View style={styles.thumb}>
            <TrailThumbnail points={record.trail} />
          </View>
          <View style={styles.titleWrap}>
            <Text style={styles.cardTitle}>{record.title}</Text>
            <Text style={styles.cardRegion}>{record.region}</Text>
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
            <Ruler size={13} color={AndeanTheme.colors.focus} />
            <Text style={styles.metaText}>
              {record.distanceKm.toFixed(1)} km
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Clock size={13} color={AndeanTheme.colors.focus} />
            <Text style={styles.metaText}>
              {formatDurationMinutes(record.durationMinutes)}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <WifiOff size={13} color={AndeanTheme.colors.focus} />
            <Text style={styles.metaText}>
              {formatBytes(
                totalPackBytes > 0
                  ? totalPackBytes
                  : record.estimatedSizeMB * 1024 * 1024,
              )}
            </Text>
          </View>
        </View>
        <Text style={styles.cardRoute}>
          {record.startPoint.name} → {record.endPoint.name}
        </Text>
      </Pressable>

      {onUpdate ? (
        <View style={styles.updateBadgeRow}>
          <RefreshCw size={12} color={AndeanTheme.colors.warningText} />
          <Text style={styles.updateBadgeText} numberOfLines={2}>
            Actualización disponible
            {outdatedReason ? ` · ${outdatedReason}` : ""}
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
              style={({ pressed }) => [
                styles.cancelBtn,
                pressed && styles.pressed,
              ]}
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
                <ActivityIndicator
                  size="small"
                  color={AndeanTheme.colors.white}
                />
              ) : (
                <Text style={styles.confirmDeleteBtnText}>Eliminar</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.cardActions}>
          <Pressable
            style={styles.open}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`Ver mapa guardado de ${record.title}`}
          >
            <Text style={styles.openLink}>Abrir ruta</Text>
            <ArrowUpRight size={15} color={AndeanTheme.colors.cta} />
          </Pressable>
          {onUpdate ? (
            <Pressable
              onPress={onUpdate}
              hitSlop={8}
              style={({ pressed }) => [
                styles.updateBtn,
                pressed && styles.pressed,
              ]}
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
            style={({ pressed }) => [
              styles.deleteBtn,
              pressed && styles.pressed,
            ]}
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
  wideHeader: { maxWidth: 1152 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: AndeanTheme.spacing.sm,
  },
  link: {
    color: AndeanTheme.colors.primaryLight,
    fontSize: 13,
    fontWeight: "700",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: AndeanTheme.colors.cardElevated,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.borderLight,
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
    fontSize: 12,
    fontWeight: "700",
    color: AndeanTheme.colors.primaryLight,
  },
  titleBlock: { gap: 6 },
  title: {
    color: AndeanTheme.colors.white,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  session: {
    color: AndeanTheme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "600",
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
    maxWidth: 1152,
    width: "100%",
    alignSelf: "center",
    gap: 14,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 32,
    flexGrow: 1,
  },
  columns: { columnGap: "2%" },
  half: { width: "49%" },
  emptyWrap: {
    gap: AndeanTheme.spacing.md,
    paddingVertical: AndeanTheme.spacing.xxl,
    paddingHorizontal: AndeanTheme.spacing.lg,
    alignItems: "center",
  },
  emptyIconBox: {
    width: 68,
    height: 68,
    borderRadius: AndeanTheme.borderRadius.full,
    backgroundColor: AndeanTheme.colors.successBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.successBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: AndeanTheme.typography.sizes.lg,
    fontWeight: "800",
    color: AndeanTheme.colors.ink,
    textAlign: "center",
  },
  emptyText: {
    maxWidth: 420,
    fontSize: AndeanTheme.typography.sizes.md,
    color: AndeanTheme.colors.inkSecondary,
    lineHeight: 22,
    textAlign: "center",
  },
  emptyCta: {
    width: "100%",
    maxWidth: 260,
    marginTop: AndeanTheme.spacing.xs,
  },
  errorWrap: { marginBottom: 4 },
  card: {
    flexGrow: 1,
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: AndeanTheme.borderRadius.lg,
    padding: AndeanTheme.spacing.md,
    gap: AndeanTheme.spacing.sm,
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
  cardBody: { gap: AndeanTheme.spacing.sm },
  pressed: { opacity: 0.85 },
  disabledBtn: { opacity: 0.6 },
  open: {
    minHeight: AndeanTheme.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginRight: "auto",
  },
  openLink: {
    fontSize: AndeanTheme.typography.sizes.sm,
    fontWeight: "700",
    color: AndeanTheme.colors.cta,
  },
  cardActions: {
    borderTopWidth: 1,
    borderTopColor: AndeanTheme.colors.fieldBorder,
    paddingTop: AndeanTheme.spacing.sm,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  updateBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: AndeanTheme.colors.warningBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.warningBorder,
    borderRadius: AndeanTheme.borderRadius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  updateBadgeText: {
    flex: 1,
    color: AndeanTheme.colors.warningText,
    fontSize: 12,
    fontWeight: "700",
  },
  updateBtn: {
    minHeight: AndeanTheme.touchTarget,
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
    fontSize: 12,
    fontWeight: "700",
  },
  deleteBtn: {
    minHeight: AndeanTheme.touchTarget,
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
    fontSize: 12,
    fontWeight: "700",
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
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  cancelBtn: {
    justifyContent: "center",
    minHeight: AndeanTheme.touchTarget,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: AndeanTheme.borderRadius.sm,
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorderStrong,
  },
  cancelBtnText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  confirmDeleteBtn: {
    minHeight: AndeanTheme.touchTarget,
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
    fontSize: 12,
    fontWeight: "700",
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  thumb: {
    width: 62,
    height: 64,
    overflow: "hidden",
    borderRadius: AndeanTheme.borderRadius.md,
    backgroundColor: AndeanTheme.colors.cta,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  titleWrap: { flex: 1, minWidth: 0 },
  cardTitle: {
    color: AndeanTheme.colors.ink,
    fontSize: AndeanTheme.typography.sizes.md,
    fontWeight: "800",
  },
  cardRegion: {
    color: AndeanTheme.colors.fieldLabel,
    fontSize: AndeanTheme.typography.sizes.sm,
  },
  cardBadge: {
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: AndeanTheme.borderRadius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  cardBadgeText: { fontSize: 12, fontWeight: "700" },
  meta: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: AndeanTheme.typography.sizes.sm,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  cardRoute: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: AndeanTheme.typography.sizes.sm,
  },
});
