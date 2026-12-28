import { RouteOverview } from "../explore/RouteOverview";
import { difficultyLabels } from "../explore/RouteCard";
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import {
  ChevronLeft,
  WifiOff,
  HardDrive,
  CheckCircle2,
} from "lucide-react-native";
import type { OfflineRoute } from "../../../core/domain/offline";
import {
  formatBytes,
  isUsableOfflineBasemap,
} from "../../../core/domain/offline";
import { GetOfflineRouteUseCase } from "../../../core/application/offline/GetOfflineRoute.usecase";
import { tileCacheDB } from "../../../infrastructure/persistence/tileCacheDB";
import { AndeanTheme } from "../../theme";
import { Banner, Button } from "../../components/ui";
import { ScreenShell, sheetStyles } from "../../components/layout";
import { TrekMap } from "../../components/map/TrekMap";
import { OfflineRouteMap } from "../../components/map/OfflineRouteMap";
import { shouldUseOfflineTrailFallback } from "../../../core/domain/offlineMapFallback";

const OFFLINE_MAP_READY_TIMEOUT_MS = 8000;

interface OfflineRouteDetailViewProps {
  routeId: string;
  onBack: () => void;
  onStart?: (pack: OfflineRoute) => void;
}

/**
 * HU-04 T12 — Consulta de una ruta descargada SIN Internet.
 * Solo lee el repositorio local (tileCacheDB): nunca toca red.
 */
export const OfflineRouteDetailView: React.FC<OfflineRouteDetailViewProps> = ({
  routeId,
  onStart,
  onBack,
}) => {
  const [record, setRecord] = useState<OfflineRoute | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [offlinePackReady, setOfflinePackReady] = useState(false);
  const [mapError, setMapError] = useState<Error | null>(null);
  const [mapTimedOut, setMapTimedOut] = useState(false);
  const [localStatus, setLocalStatus] = useState<"loading" | "offline" | "trace">("loading");

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const stored = await GetOfflineRouteUseCase(routeId, {
          get: (id) => tileCacheDB.get(id),
        });
        if (alive) setRecord(stored);
      } catch (err: any) {
        if (alive)
          setError(err?.message ?? "No se pudo abrir la ruta offline.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [routeId]);

  useEffect(() => {
    if (!record?.pmtilesPath) return;
    setOfflinePackReady(false);
    setLocalStatus("loading");
    setMapError(null);
    setMapTimedOut(false);
    const timeout = setTimeout(
      () => setMapTimedOut(true),
      OFFLINE_MAP_READY_TIMEOUT_MS,
    );
    return () => clearTimeout(timeout);
  }, [record?.pmtilesPath]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={AndeanTheme.colors.primaryLight} />
        <Text style={styles.muted}>Abriendo ruta descargada…</Text>
      </View>
    );
  }

  if (error || !record) {
    return (
      <View style={styles.container}>
        <Pressable
          onPress={onBack}
          accessibilityLabel="Volver a descargas"
          accessibilityRole="button"
          style={styles.backBtn}
        >
          <ChevronLeft size={16} color={AndeanTheme.colors.text} />
          <Text style={styles.backText}>Descargas</Text>
        </Pressable>
        <Banner tone="error" message={error ?? "Ruta offline no disponible."} />
      </View>
    );
  }

  const downloadedLabel = new Date(record.downloadedAt).toLocaleDateString(
    "es-BO",
    { day: "2-digit", month: "short", year: "numeric" },
  );
  const hasUsableBasemap = isUsableOfflineBasemap(record);
  const showTrailFallback =
    !hasUsableBasemap ||
    shouldUseOfflineTrailFallback({
      hasLocalPack: hasUsableBasemap,
      mapReady: offlinePackReady,
      mapError: Boolean(mapError),
      timedOut: mapTimedOut,
    });
  const totalPackBytes = record.gpxBytes + record.pmtilesBytes;
  return (
    <ScreenShell
      body="none"
      header={
        <>
          <View style={styles.topBar}>
            <Pressable
              onPress={onBack}
              accessibilityLabel="Volver a descargas"
              accessibilityRole="button"
              style={styles.backBtn}
            >
              <ChevronLeft size={16} color={AndeanTheme.colors.text} />
              <Text style={styles.backText}>Descargas</Text>
            </Pressable>
            <View style={styles.badge}>
              <View style={styles.badgeDot} />
              <Text style={styles.badgeText}>SIN CONEXIÓN</Text>
            </View>
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>{record.title}</Text>
            <Text style={styles.region}>{record.region}</Text>
          </View>
        </>
      }
    >
      <ScrollView
        style={styles.sheetScroll}
        contentContainerStyle={styles.content}
      >
        {!showTrailFallback && (
          <View style={styles.mapStatus}>
            {offlinePackReady ? (
              <CheckCircle2 size={18} color={AndeanTheme.colors.successText} />
            ) : (
              <ActivityIndicator
                color={AndeanTheme.colors.successText}
                size="small"
              />
            )}
            <Text accessibilityLiveRegion="polite" style={styles.statusText}>
              {offlinePackReady
                ? "Mapa y recorrido disponibles sin internet."
                : "Abriendo el mapa guardado…"}
            </Text>
          </View>
        )}

        {showTrailFallback ? (
          <>
            <OfflineRouteMap key={record.pmtilesPath} route={record} onStatus={setLocalStatus} />
            <Text style={sheetStyles.muted}>
              {localStatus === "trace"
                ? "Sin cobertura confirmada. Centra el recorrido o revisa la descarga antes de salir."
                : "Arrastra para explorar y toca el mapa para ver coordenadas."}
            </Text>
          </>
        ) : (
          <TrekMap
            trail={record.trail}
            pointsOfInterest={record.checkpoints}
            start={record.startPoint}
            end={record.endPoint}
            offlinePackPath={hasUsableBasemap ? record.pmtilesPath : undefined}
            onMapReady={setOfflinePackReady}
            onMapError={(nextError) => {
              setOfflinePackReady(false);
              setMapError(nextError);
            }}
            followUser={false}
            height={272}
            accessibilityLabel={`Mapa de ${record.title}`}
          />
        )}

        {onStart &&
        record.trail.length >= 2 &&
        (showTrailFallback
          ? localStatus !== "loading"
          : offlinePackReady || Boolean(mapError)) ? (
          <Button
            title="Iniciar recorrido sin conexión"
            onPress={() => onStart(record)}
          />
        ) : !onStart ? (
          <Text style={sheetStyles.muted}>
            Para grabar el recorrido, inicia sesión antes de perder la señal.
          </Text>
        ) : null}
        <View style={styles.routeInfo}>
          <Text style={styles.metricLabel}>
            Dificultad{" "}
            {difficultyLabels[record.difficulty].toLocaleLowerCase("es")}
          </Text>
          <Text style={styles.metricValue}>
            {record.startPoint.name} → {record.endPoint.name}
          </Text>
        </View>
        <RouteOverview route={record} />
        <Text style={styles.description}>{record.description}</Text>

        <Text style={sheetStyles.sectionTitle}>
          Puntos relevantes ({record.checkpoints.length})
        </Text>
        {record.checkpoints.length === 0 ? (
          <Text style={sheetStyles.muted}>
            Sin puntos registrados para esta ruta.
          </Text>
        ) : (
          record.checkpoints.map((cp) => (
            <View key={cp.id} style={styles.checkpoint}>
              <Text style={styles.checkpointName}>
                {cp.name} · {cp.category}
              </Text>
              {cp.notes ? (
                <Text style={sheetStyles.muted}>{cp.notes}</Text>
              ) : null}
            </View>
          ))
        )}

        <View style={styles.footer}>
          <WifiOff size={12} color={AndeanTheme.colors.fieldIcon} />
          <Text style={styles.footerText}>
            Descargada {downloadedLabel} ·{" "}
            {formatBytes(
              totalPackBytes > 0
                ? totalPackBytes
                : record.estimatedSizeMB * 1024 * 1024,
            )}
          </Text>
          <HardDrive size={12} color={AndeanTheme.colors.fieldIcon} />
          <Text style={styles.footerText}>Mapa vectorial y recorrido GPX</Text>
          <CheckCircle2 size={12} color={AndeanTheme.colors.primaryDark} />
        </View>
      </ScrollView>
    </ScreenShell>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: AndeanTheme.colors.background },
  sheetScroll: { flex: 1 },
  content: {
    maxWidth: 740,
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: AndeanTheme.spacing.lg,
    paddingTop: AndeanTheme.spacing.lg,
    paddingBottom: AndeanTheme.spacing.xxl,
    gap: AndeanTheme.spacing.md,
  },
  center: {
    flex: 1,
    backgroundColor: AndeanTheme.colors.background,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 24,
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
  backBtn: {
    minHeight: AndeanTheme.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
  },
  backText: {
    color: AndeanTheme.colors.text,
    fontSize: 12,
    fontWeight: "800",
  },
  titleBlock: { gap: 6 },
  title: {
    color: AndeanTheme.colors.white,
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  region: {
    color: AndeanTheme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  description: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  mapStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: AndeanTheme.spacing.sm,
    padding: AndeanTheme.spacing.md,
    borderRadius: AndeanTheme.borderRadius.md,
    backgroundColor: AndeanTheme.colors.successBg,
  },
  statusText: {
    flex: 1,
    fontSize: AndeanTheme.typography.sizes.sm,
    fontWeight: "700",
    color: AndeanTheme.colors.successText,
  },
  routeInfo: { gap: AndeanTheme.spacing.xs },
  metricLabel: {
    color: AndeanTheme.colors.successText,
    fontSize: AndeanTheme.typography.sizes.sm,
    fontWeight: "700",
  },
  metricValue: {
    color: AndeanTheme.colors.ink,
    fontSize: AndeanTheme.typography.sizes.md,
    fontWeight: "700",
  },
  checkpoint: {
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    padding: 10,
    gap: 2,
  },
  checkpointName: {
    color: AndeanTheme.colors.ink,
    fontSize: 12,
    fontWeight: "800",
  },
  muted: { color: AndeanTheme.colors.textSecondary, fontSize: 12 },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    padding: 10,
    flexWrap: "wrap",
  },
  footerText: { color: AndeanTheme.colors.fieldHint, fontSize: 11 },
});
