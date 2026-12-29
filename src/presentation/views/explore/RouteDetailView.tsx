import { ReportRoute } from "./ReportRoute";
import { TrailProfile } from "../../components/field/TrailProfile";
import { PackingList } from "../../components/field/PackingList";
import { RouteImage } from "./RouteArtwork";
import { supportsOfflineFiles } from "../../../infrastructure/persistence/tileCacheDB";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Download,
  MapPin,
  Share2,
  WifiOff,
} from "lucide-react-native";
import type { RouteModel } from "../../../core/domain/types";
import { isOfflinePackOutdated } from "../../../core/domain/offline";
import {
  CheckRouteDownloadAvailabilityUseCase,
  GetRoutePreviewPointsUseCase,
  hasDownloadPackage,
} from "../../../core/application/explore/RouteDetailSupport.usecase";
import {
  DEFAULT_MAP_THEME,
  type OnlineMapTheme,
} from "../../../infrastructure/map/mapStyle";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { AndeanTheme } from "../../theme";
import {
  ActionSurface,
  Banner,
  Button,
  FadeSlideIn,
  ROUTE_TRANSITION_IDS,
  routeBackId,
} from "../../components/ui";
import { RouteMap } from "../../components/map/RouteMap";
import { MapThemeSelector } from "../../components/map/MapThemeSelector";
import { ShareModal } from "./ShareModal";
import { DownloadRouteModal } from "./DownloadRouteModal";
import { RouteOverview } from "./RouteOverview";
import { CheckpointTimeline } from "./CheckpointTimeline";
import { difficultyColor, difficultyLabels } from "./RouteCard";
import { useRouteDetail } from "./useRouteDetail";

interface RouteDetailViewProps {
  routeId: string;
  initialRoute?: RouteModel;
  skipEnterAnimation?: boolean;
  onBack: () => void;
  onRequireAuth?: () => void;
  onStartActivity?: (route: RouteModel) => void;
  /**
   * HU-05 — Gate de auth para compartir: si el usuario es invitado, el padre
   * lo lleva a Login conservando la ruta; al volver, `autoOpenShare` retoma
   * el flujo reabriendo el ShareModal. Sin este callback se usa onRequireAuth
   * + reapertura local mientras el componente siga montado.
   */
  onShareRequireAuth?: (routeId: string) => void;
  autoOpenShare?: boolean;
  onShareAutoOpened?: () => void;
}

/** Reset transient map and modal state when a second deep link arrives. */
export function RouteDetailView(props: RouteDetailViewProps) {
  return <RouteDetail key={props.routeId} {...props} />;
}

function RouteDetail({
  routeId,
  initialRoute,
  skipEnterAnimation = false,
  onBack,
  onRequireAuth,
  onStartActivity,
  onShareRequireAuth,
  autoOpenShare,
  onShareAutoOpened,
}: RouteDetailViewProps) {
  const { isAuthenticated, exitGuest } = useAuth();
  const { width, fontScale } = useWindowDimensions();
  const wide = width / fontScale >= 840;
  const desktop = width / fontScale >= 1100;

  const { route: detail, record, setRecord, storageError, notice, error, retry } =
    useRouteDetail(routeId);
  // The catalog omits checkpoints and geometry. Use it only for the transition header.
  const route = detail ?? (!error && initialRoute?.id === routeId ? initialRoute : null);
  const [theme, setTheme] = useState<OnlineMapTheme>(DEFAULT_MAP_THEME);
  const [modal, setModal] = useState<"share" | "download" | null>(null);
  const trail = useMemo(
    () => (route ? GetRoutePreviewPointsUseCase(route) : []),
    [route],
  );
  const login = onRequireAuth ?? exitGuest;
  const canDownload = useMemo(
    () => detail && hasDownloadPackage(detail),
    [detail],
  );
  const stale =
    record && route && isOfflinePackOutdated(record, route).outdated;

  useEffect(() => {
    if (isAuthenticated && autoOpenShare && detail) {
      setModal("share");
      onShareAutoOpened?.();
    }
  }, [autoOpenShare, isAuthenticated, detail, onShareAutoOpened]);

  function share() {
    if (isAuthenticated) setModal("share");
    else if (onShareRequireAuth) onShareRequireAuth(routeId);
    else login();
  }
  function download() {
    if (!detail || !canDownload) return;
    const availability = CheckRouteDownloadAvailabilityUseCase(
      detail,
      isAuthenticated,
    );
    if (availability.available) setModal("download");
    else if (availability.reason === "authentication_required") login();
  }

  const back = (
    <ActionSurface dark
      nativeID={routeBackId}
      onPress={onBack}
      accessibilityLabel="Volver al catálogo"
      accessibilityRole="button"
      style={({ pressed, hovered }) => [
        s.back,
        hovered && s.backHover,
        pressed && s.pressed,
      ]}
    >
      <ChevronLeft size={19} color={colors.primaryLight} />
      <Text style={s.link}>Catálogo</Text>
    </ActionSurface>
  );

  if (!route)
    return (
      <View style={s.screen}>
        <View style={s.wrap}>
          <View style={s.head}>{back}</View>
        </View>
        <View style={s.sheet}>
          <View style={[s.bodyInner, s.stateCenter]}>
            {error ? (
              <View style={s.errorBox}>
                <Banner tone="error" message={error} />
                <Button title="Reintentar" onPress={retry} />
              </View>
            ) : (
              <>
                <ActivityIndicator color={colors.cta} />
                <Text accessibilityLiveRegion="polite" style={s.copy}>
                  Cargando ruta…
                </Text>
              </>
            )}
          </View>
        </View>
      </View>
    );

  const levelDotColor = difficultyColor[route.difficulty];

  const statusCallouts = (
    <View style={s.callouts}>
      {record && (
        <View
          style={[s.callout, stale ? s.calloutWarn : s.calloutSuccess]}
          accessibilityLiveRegion="polite"
        >
          {stale ? (
            <AlertTriangle size={16} color={colors.warningText} />
          ) : (
            <CheckCircle2 size={16} color={colors.successText} />
          )}
          <Text
            style={[
              s.calloutText,
              stale ? s.calloutWarnText : s.calloutSuccessText,
            ]}
          >
            {stale
              ? "Hay una versión más reciente de esta ruta."
              : "Ruta guardada en este dispositivo."}
          </Text>
        </View>
      )}
      {canDownload && !supportsOfflineFiles && !isAuthenticated && (
        <View style={[s.callout, s.calloutWarn]}>
          <WifiOff size={16} color={colors.warningText} />
          <Text style={[s.calloutText, s.calloutWarnText]}>
            Para usar el mapa sin conexión, descarga la ruta en la app móvil
            antes de salir.
          </Text>
        </View>
      )}
      {!canDownload && (
        <View style={[s.callout, s.calloutWarn]}>
          <WifiOff size={16} color={colors.warningText} />
          <Text style={[s.calloutText, s.calloutWarnText]}>
            Mapa sin conexión no disponible.{" "}
            {record
              ? "Conserva tu copia guardada."
              : "Necesitarás internet para consultar el mapa."}
          </Text>
        </View>
      )}
      {storageError && (
        <View style={[s.callout, s.calloutWarn]}>
          <AlertTriangle size={16} color={colors.warningText} />
          <Text style={[s.calloutText, s.calloutWarnText]}>
            No se pudieron comprobar las descargas del dispositivo.
          </Text>
        </View>
      )}
    </View>
  );

  const actionButtons = (
    <View style={s.actions}>
      <View style={s.actionCell}>
        <Button
          title="Compartir"
          accessibilityLabel="Compartir ruta"
          variant="outline-muted"
          onPress={share}
          icon={<Share2 size={17} color={colors.cta} />}
        />
      </View>
      {canDownload && (supportsOfflineFiles || isAuthenticated) && (
        <View style={s.actionCell}>
          <Button
            title={
              !supportsOfflineFiles
                ? "Mapa sin conexión"
                : stale
                  ? "Actualizar"
                  : record
                    ? "Descargar de nuevo"
                    : "Descargar"
            }
            onPress={download}
            variant="outline-muted"
            accessibilityLabel={
              !supportsOfflineFiles
                ? "Ver información del mapa sin conexión"
                : stale
                  ? "Actualizar paquete offline de la ruta"
                  : "Descargar ruta para uso offline"
            }
            icon={<Download size={17} color={colors.cta} />}
          />
        </View>
      )}
    </View>
  );

  const guestCta = !isAuthenticated ? (
    <View style={[s.guestCard, wide && s.guestCardRail]}>
      <Text style={s.guestCopy}>
        Inicia sesión para compartir la ruta o registrar tu recorrido con GPS.
      </Text>
      <Button
        title="Iniciar sesión / Crear cuenta"
        accessibilityLabel="Iniciar sesión o crear cuenta"
        onPress={login}
      />
    </View>
  ) : null;

  const primaryGpsCta =
    isAuthenticated && onStartActivity ? (
      <Button
        title="Iniciar recorrido (GPS)"
        accessibilityLabel="Iniciar recorrido guiado con GPS"
        icon={<Activity size={17} color={colors.white} />}
        onPress={() => onStartActivity(route)}
      />
    ) : null;

  const mapBlock = (
    <View style={s.mapSection}>
      <RouteMap
        start={route.startPoint}
        end={route.endPoint}
        trail={trail}
        pointsOfInterest={route.checkpoints}
        height={desktop ? 384 : wide ? 344 : 252}
        mapTheme={theme}
        accessibilityLabel={"Mapa de " + route.title}
      >
        <MapThemeSelector
          value={theme}
          onChange={setTheme}
          offlinePackActive={false}
        />
      </RouteMap>
      {trail.length < 2 && (
        <View style={[s.callout, s.calloutWarn]}>
          <AlertTriangle size={16} color={colors.warningText} />
          <Text style={[s.calloutText, s.calloutWarnText]}>
            Solo hay referencias de inicio y fin. Falta el trazado de la ruta.
          </Text>
        </View>
      )}
    </View>
  );

  const narrativeBlock = (
    <View style={s.narrative}>
      <PackingList id={route.id} route={route} />
      <TrailProfile
        distance={route.distanceKm}
        gain={route.elevationGainM}
        minutes={route.durationMinutes}
        points={record && !stale ? record.trail : (route.waypoints ?? [])}
      />
      <View style={s.sectionBlock}>
        <Text accessibilityRole="header" style={s.section}>
          Itinerario
        </Text>
        <Text style={s.prose}>{route.description}</Text>
      </View>

      <View style={s.sectionDivider} />

      <View style={s.sectionBlock}>
        <View style={s.sectionHead}>
          <Text accessibilityRole="header" style={s.section}>
            Puntos de interés
          </Text>
          <View style={s.countBadge}>
            <Text style={s.countBadgeText}>{route.checkpoints.length}</Text>
          </View>
        </View>
        <CheckpointTimeline checkpoints={route.checkpoints} />
        <ReportRoute
          routeId={route.id}
          title={route.title}
          login={isAuthenticated ? undefined : login}
        />
      </View>
    </View>
  );

  const bodyContent = (
    <>
      {notice ? (
        <View style={[s.callout, s.calloutInfo]}>
          <Text accessibilityLiveRegion="polite" style={s.copy}>
            {notice}
          </Text>
        </View>
      ) : null}

      {wide ? (
        <View style={s.twoCol}>
          <View style={s.mainCol}>
            {mapBlock}
            {narrativeBlock}
          </View>
          <View style={[s.sideCol, desktop && s.sideColDesktop]}>
            <View style={s.briefCard}>
              <RouteOverview route={route} />
              {primaryGpsCta}
              {actionButtons}
              {statusCallouts}
              {guestCta}
            </View>
          </View>
        </View>
      ) : (
        <View style={s.singleCol}>
          {mapBlock}
          <RouteOverview route={route} />
          {actionButtons}
          {statusCallouts}
          {primaryGpsCta}
          {narrativeBlock}
          {guestCta}
        </View>
      )}
    </>
  );

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.scrollContent}>
        <View style={s.wrap}>
          <View style={[s.head, wide && s.headWide]}>
            <View
              style={StyleSheet.absoluteFill}
              testID={ROUTE_TRANSITION_IDS.hero}
            >
              <RouteImage route={route} shade />
            </View>
            <View style={s.bar}>
              {back}
              <View style={s.badge} testID={ROUTE_TRANSITION_IDS.badge}>
                <View style={[s.badgeDot, { backgroundColor: levelDotColor }]} />
                <Text style={s.badgeText}>
                  {difficultyLabels[route.difficulty]}
                </Text>
              </View>
            </View>
            <View style={s.heroMeta}>
              {route.region ? (
                <View style={s.regionRow}>
                  <MapPin size={14} color={colors.primaryLight} />
                  <Text style={s.region}>{route.region}</Text>
                </View>
              ) : null}
              <Text
                style={[s.title, wide && s.titleWide]}
                accessibilityRole="header"
                testID={ROUTE_TRANSITION_IDS.title}
              >
                {route.title}
              </Text>
              <Text style={s.ends}>
                {route.startPoint.name} → {route.endPoint.name}
              </Text>
            </View>
          </View>
        </View>

        <View style={s.sheet}>
          {!detail ? (
            <View style={[s.bodyInner, s.stateCenter]}>
              <ActivityIndicator color={colors.cta} />
              <Text accessibilityLiveRegion="polite" style={s.copy}>
                Cargando ruta…
              </Text>
            </View>
          ) : skipEnterAnimation ? (
            <View style={s.bodyInner}>{bodyContent}</View>
          ) : (
            <FadeSlideIn duration={220} offset={10} style={s.bodyInner}>
              {bodyContent}
            </FadeSlideIn>
          )}
        </View>
      </ScrollView>

      {isAuthenticated && modal === "share" && (
        <ShareModal route={route} onClose={() => setModal(null)} />
      )}
      {isAuthenticated && modal === "download" && detail && canDownload && (
        <DownloadRouteModal
          visible
          route={detail}
          onClose={() => setModal(null)}
          onCompleted={setRecord}
        />
      )}
    </View>
  );
}

const {
  colors,
  spacing,
  borderRadius,
  touchTarget,
  typography: { sizes },
} = AndeanTheme;

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scrollContent: { flexGrow: 1 },
  wrap: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 1152,
  },
  head: {
    paddingTop: spacing.md,
    overflow: "hidden",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  headWide: {
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  back: {
    backgroundColor: colors.overlay,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    minHeight: touchTarget,
    gap: spacing.xs,
  },
  backHover: {
    backgroundColor: colors.cardElevated,
    borderColor: colors.primaryLight,
  },
  pressed: { opacity: 0.72 },
  link: { fontSize: sizes.sm, fontWeight: "700", color: colors.primaryLight },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.cardElevated,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingVertical: 7,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.full,
  },
  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: borderRadius.full,
  },
  badgeText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: sizes.sm,
  },
  heroMeta: {
    gap: 6,
    maxWidth: 780,
  },
  regionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  region: {
    fontSize: sizes.sm,
    fontWeight: "700",
    color: colors.successBorder,
  },
  title: {
    alignSelf: "flex-start",
    fontSize: sizes.xl,
    fontWeight: "800",
    color: colors.white,
    letterSpacing: -0.4,
  },
  titleWide: {
    fontSize: sizes.xxl,
    letterSpacing: -0.6,
  },
  ends: {
    fontSize: sizes.sm,
    color: colors.text,
    lineHeight: 20,
    opacity: 0.92,
  },
  sheet: {
    flexGrow: 1,
    backgroundColor: colors.sheet,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
  },
  bodyInner: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 1152,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  stateCenter: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.xxl,
  },
  errorBox: {
    width: "100%",
    maxWidth: 460,
    gap: spacing.md,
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
  mapSection: {
    gap: spacing.sm,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  actionCell: {
    flexGrow: 1,
    flexBasis: 132,
  },
  callouts: {
    gap: spacing.sm,
  },
  callout: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
  },
  calloutWarn: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warningBorder,
  },
  calloutSuccess: {
    backgroundColor: colors.successBg,
    borderColor: colors.successBorder,
  },
  calloutInfo: {
    backgroundColor: colors.field,
    borderColor: colors.fieldBorder,
  },
  calloutText: {
    flex: 1,
    fontSize: sizes.sm,
    lineHeight: 20,
    fontWeight: "600",
  },
  calloutWarnText: {
    color: colors.warningText,
  },
  calloutSuccessText: {
    color: colors.successText,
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
  section: {
    fontWeight: "800",
    color: colors.ink,
    fontSize: sizes.lg,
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
  prose: {
    color: colors.inkSecondary,
    fontSize: sizes.md,
    lineHeight: 24,
    maxWidth: 640,
  },
  copy: {
    color: colors.inkSecondary,
    fontSize: sizes.md,
    lineHeight: 22,
  },
  guestCard: {
    backgroundColor: colors.field,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    padding: spacing.lg,
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  guestCardRail: {
    marginTop: 0,
    padding: spacing.md,
  },
  guestCopy: {
    color: colors.inkSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
});
