import { TrailProfile } from "../../components/field/TrailProfile";
import { PackingList } from "../../components/field/PackingList";
import { RouteOverview } from "../explore/RouteOverview";
import { CheckpointTimeline } from "../explore/CheckpointTimeline";
import { difficultyLabels } from "../explore/RouteCard";
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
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
import { Banner, Button, FadeSlideIn } from "../../components/ui";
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
  const { width, fontScale } = useWindowDimensions();
  const wide = width / fontScale >= 840;
  const desktop = width / fontScale >= 1100;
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

  const mapBlock = (
    <View style={styles.mapBlock}>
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
          <OfflineRouteMap
            key={record.pmtilesPath}
            route={record}
            onStatus={setLocalStatus}
          />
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
          height={desktop ? 380 : wide ? 340 : 272}
          accessibilityLabel={`Mapa de ${record.title}`}
        />
      )}
    </View>
  );

  const actionCta =
    onStart &&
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
    ) : null;

  const packFooter = (
    <View style={styles.footer}>
      <View style={styles.footerItem}>
        <WifiOff size={13} color={AndeanTheme.colors.fieldIcon} />
        <Text style={styles.footerText}>
          Descargada {downloadedLabel} ·{" "}
          {formatBytes(
            totalPackBytes > 0
              ? totalPackBytes
              : record.estimatedSizeMB * 1024 * 1024,
          )}
        </Text>
      </View>
      <View style={styles.footerItem}>
        <HardDrive size={13} color={AndeanTheme.colors.fieldIcon} />
        <Text style={styles.footerText}>Mapa vectorial y recorrido GPX</Text>
        <CheckCircle2 size={13} color={AndeanTheme.colors.primaryDark} />
      </View>
    </View>
  );

  const narrativeBlock = (
    <View style={styles.narrative}>
      <PackingList id={record.routeId} route={record} />
      <TrailProfile
        distance={record.distanceKm}
        gain={record.elevationGainM}
        minutes={record.durationMinutes}
        points={record.trail}
      />
      <View style={styles.sectionBlock}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          Itinerario
        </Text>
        <Text style={styles.description}>{record.description}</Text>
      </View>

      <View style={styles.sectionDivider} />

      <View style={styles.sectionBlock}>
        <View style={styles.sectionHead}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            Puntos relevantes
          </Text>
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>
              {record.checkpoints.length}
            </Text>
          </View>
        </View>
        <CheckpointTimeline
          checkpoints={record.checkpoints}
          emptyMessage="Sin puntos registrados para esta ruta."
        />
      </View>
    </View>
  );

  return (
    <ScreenShell
      body="none"
      darkZoneStyle={styles.wideHeader}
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
              <Text style={styles.badgeText}>Sin conexión</Text>
            </View>
          </View>
          <View style={styles.titleBlock}>
            <Text style={[styles.title, wide && styles.titleWide]}>
              {record.title}
            </Text>
            <Text style={styles.region}>
              {record.region} · {record.startPoint.name} →{" "}
              {record.endPoint.name}
            </Text>
          </View>
        </>
      }
    >
      <ScrollView
        style={styles.sheetScroll}
        contentContainerStyle={styles.content}
      >
        <FadeSlideIn duration={200} offset={8}>
          {wide ? (
            <View style={styles.twoCol}>
              <View style={styles.mainCol}>
                {mapBlock}
                {narrativeBlock}
              </View>
              <View style={[styles.sideCol, desktop && styles.sideColDesktop]}>
                <View style={styles.briefCard}>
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
                  {actionCta}
                  {packFooter}
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.singleCol}>
              {mapBlock}
              {actionCta}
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
              {narrativeBlock}
              {packFooter}
            </View>
          )}
        </FadeSlideIn>
      </ScrollView>
    </ScreenShell>
  );
};

const {
  colors,
  spacing,
  borderRadius,
  typography: { sizes },
} = AndeanTheme;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  wideHeader: { maxWidth: 1152 },
  sheetScroll: { flex: 1 },
  content: {
    maxWidth: 1152,
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  center: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.cardElevated,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primaryLight,
  },
  backBtn: {
    minHeight: AndeanTheme.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    paddingHorizontal: spacing.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: borderRadius.full,
  },
  backText: {
    color: colors.text,
    fontSize: sizes.sm,
    fontWeight: "700",
  },
  titleBlock: { gap: 6 },
  title: {
    color: colors.white,
    fontSize: sizes.xl,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  titleWide: {
    fontSize: sizes.xxl,
    letterSpacing: -0.6,
  },
  region: {
    color: colors.textSecondary,
    fontSize: sizes.sm,
    fontWeight: "600",
  },
  twoCol: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 28,
  },
  mainCol: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xl,
  },
  sideCol: {
    width: 332,
    flexShrink: 0,
  },
  sideColDesktop: {
    width: 372,
  },
  singleCol: {
    gap: spacing.md,
  },
  briefCard: {
    backgroundColor: colors.sheet,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    padding: spacing.lg,
    gap: spacing.md,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  mapBlock: {
    gap: spacing.sm,
  },
  narrative: {
    gap: spacing.lg,
  },
  sectionBlock: {
    gap: spacing.md,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: sizes.lg,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.25,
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
  sectionDivider: {
    height: 1,
    backgroundColor: colors.fieldBorder,
  },
  description: {
    color: colors.inkSecondary,
    fontSize: sizes.md,
    lineHeight: 24,
    maxWidth: 640,
  },
  mapStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.successBorder,
    backgroundColor: colors.successBg,
  },
  statusText: {
    flex: 1,
    fontSize: sizes.sm,
    fontWeight: "700",
    color: colors.successText,
  },
  routeInfo: { gap: spacing.xs },
  metricLabel: {
    color: colors.successText,
    fontSize: sizes.sm,
    fontWeight: "700",
  },
  metricValue: {
    color: colors.ink,
    fontSize: sizes.md,
    fontWeight: "700",
    lineHeight: 21,
  },
  muted: { color: colors.textSecondary, fontSize: 12 },
  footer: {
    gap: 8,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    borderRadius: borderRadius.md,
    padding: spacing.md,
  },
  footerItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  footerText: {
    color: colors.fieldHint,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
});
