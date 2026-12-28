import { RouteImage } from "./RouteArtwork";
import { supportsOfflineFiles } from "../../../infrastructure/persistence/tileCacheDB";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  Activity,
  ChevronLeft,
  Download,
  MapPin,
  Share2,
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
import { Banner, Button } from "../../components/ui";
import { RouteMap } from "../../components/map/RouteMap";
import { MapThemeSelector } from "../../components/map/MapThemeSelector";
import { ShareModal } from "./ShareModal";
import { DownloadRouteModal } from "./DownloadRouteModal";
import { RouteOverview } from "./RouteOverview";
import { difficultyLabels } from "./RouteCard";
import { useRouteDetail } from "./useRouteDetail";

interface RouteDetailViewProps {
  routeId: string;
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
  onBack,
  onRequireAuth,
  onStartActivity,
  onShareRequireAuth,
  autoOpenShare,
  onShareAutoOpened,
}: RouteDetailViewProps) {
  const { isAuthenticated, exitGuest } = useAuth();
  const { route, record, setRecord, storageError, notice, error, retry } =
    useRouteDetail(routeId);
  const [theme, setTheme] = useState<OnlineMapTheme>(DEFAULT_MAP_THEME);
  const [modal, setModal] = useState<"share" | "download" | null>(null);
  const trail = useMemo(
    () => (route ? GetRoutePreviewPointsUseCase(route) : []),
    [route],
  );
  const login = onRequireAuth ?? exitGuest;
  const canDownload = useMemo(
    () => route && hasDownloadPackage(route),
    [route],
  );
  const stale =
    record && route && isOfflinePackOutdated(record, route).outdated;

  useEffect(() => {
    if (isAuthenticated && autoOpenShare && route) {
      setModal("share");
      onShareAutoOpened?.();
    }
  }, [autoOpenShare, isAuthenticated, route, onShareAutoOpened]);

  function share() {
    if (isAuthenticated) setModal("share");
    else if (onShareRequireAuth) onShareRequireAuth(routeId);
    else login();
  }
  function download() {
    if (!route || !canDownload) return;
    const availability = CheckRouteDownloadAvailabilityUseCase(
      route,
      isAuthenticated,
    );
    if (availability.available) setModal("download");
    else if (availability.reason === "authentication_required") login();
  }
  const back = (
    <Pressable
      onPress={onBack}
      accessibilityLabel="Volver al catálogo"
      accessibilityRole="button"
      style={({ pressed }) => [s.back, pressed && s.pressed]}
    >
      <ChevronLeft size={19} color={colors.primaryLight} />
      <Text style={s.link}>Catálogo</Text>
    </Pressable>
  );
  if (!route)
    return (
      <View style={s.screen}>
        <View style={s.head}>{back}</View>
        <View style={s.body}>
          {error ? (
            <>
              <Banner tone="error" message={error} />
              <Button title="Reintentar" onPress={retry} />
            </>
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
    );

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.wrap}>
        <View style={s.head}>
          <RouteImage route={route} shade />
          <View style={s.bar}>
            {back}
            <Text style={s.badge}>{difficultyLabels[route.difficulty]}</Text>
          </View>
          {route.region ? <Text style={s.region}>{route.region}</Text> : null}
          <Text style={s.title} accessibilityRole="header">
            {route.title}
          </Text>
          <Text style={s.ends}>
            {route.startPoint.name} → {route.endPoint.name}
          </Text>
        </View>
        <View style={s.body}>
          {notice ? (
            <Text accessibilityLiveRegion="polite" style={s.copy}>
              {notice}
            </Text>
          ) : null}
          <RouteMap
            start={route.startPoint}
            end={route.endPoint}
            trail={trail}
            pointsOfInterest={route.checkpoints}
            height={252}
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
            <Text style={s.warning}>
              Solo hay referencias de inicio y fin. Falta el trazado de la ruta.
            </Text>
          )}
          <RouteOverview route={route} />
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
          {record && (
            <Text style={s.local} accessibilityLiveRegion="polite">
              {stale
                ? "Hay una versión más reciente de esta ruta."
                : "Ruta guardada en este dispositivo."}
            </Text>
          )}
          {canDownload && !supportsOfflineFiles && !isAuthenticated && (
            <Text style={s.warning}>
              Para usar el mapa sin conexión, descarga la ruta en la app móvil
              antes de salir.
            </Text>
          )}
          {!canDownload && (
            <Text style={s.warning}>
              Mapa sin conexión no disponible.{" "}
              {record
                ? "Conserva tu copia guardada."
                : "Necesitarás internet para consultar el mapa."}
            </Text>
          )}
          {storageError && (
            <Text style={s.warning}>
              No se pudieron comprobar las descargas del dispositivo.
            </Text>
          )}
          {isAuthenticated && onStartActivity && (
            <Button
              title="Iniciar recorrido (GPS)"
              accessibilityLabel="Iniciar recorrido guiado con GPS"
              icon={<Activity size={17} color={colors.white} />}
              onPress={() => onStartActivity(route)}
            />
          )}
          <Text accessibilityRole="header" style={s.section}>
            Itinerario
          </Text>
          <Text style={s.copy}>{route.description}</Text>
          <Text accessibilityRole="header" style={s.section}>
            Puntos de interés ({route.checkpoints.length})
          </Text>
          {route.checkpoints.length === 0 && (
            <Text style={s.copy}>
              No hay puntos registrados para esta ruta.
            </Text>
          )}
          {route.checkpoints.map((cp) => (
            <View key={cp.id} style={s.point}>
              <MapPin color={colors.focus} size={18} />
              <View style={s.pointCopy}>
                <Text style={s.name}>
                  {cp.name} · {cp.category}
                </Text>
                {cp.notes ? <Text style={s.copy}>{cp.notes}</Text> : null}
              </View>
            </View>
          ))}
          {!isAuthenticated && (
            <View style={s.message}>
              <Text style={s.copy}>
                Inicia sesión para compartir la ruta o registrar tu recorrido
                con GPS.
              </Text>
              <Button
                title="Iniciar sesión / Crear cuenta"
                accessibilityLabel="Iniciar sesión o crear cuenta"
                onPress={login}
              />
            </View>
          )}
        </View>
      </ScrollView>
      {isAuthenticated && modal === "share" && (
        <ShareModal route={route} onClose={() => setModal(null)} />
      )}
      {isAuthenticated && modal === "download" && canDownload && (
        <DownloadRouteModal
          visible
          route={route}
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
  wrap: { flexGrow: 1, alignSelf: "center", width: "100%", maxWidth: 860 },
  actionCell: { flexGrow: 1, flexBasis: 132 },
  head: {
    paddingTop: spacing.sm,
    overflow: "hidden",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  back: {
    backgroundColor: colors.overlay,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    minHeight: touchTarget,
    gap: spacing.xs,
  },
  pressed: { opacity: 0.65 },
  link: { fontSize: sizes.sm, fontWeight: "700", color: colors.primaryLight },
  badge: {
    color: colors.text,
    fontWeight: "700",
    fontSize: sizes.sm,
    backgroundColor: colors.cardElevated,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.full,
  },
  region: {
    fontSize: sizes.sm,
    fontWeight: "700",
    color: colors.successBorder,
  },
  title: { fontSize: sizes.xl, fontWeight: "800", color: colors.text },
  ends: { fontSize: sizes.sm, color: colors.text, lineHeight: 19 },
  body: {
    flexGrow: 1,
    backgroundColor: colors.sheet,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  actions: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  copy: { color: colors.inkSecondary, fontSize: sizes.md, lineHeight: 22 },
  message: { gap: spacing.sm, paddingVertical: spacing.md },
  local: { fontWeight: "600", color: colors.successText, fontSize: sizes.sm },
  warning: {
    backgroundColor: colors.warningBg,
    color: colors.warningText,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    fontSize: sizes.sm,
    lineHeight: 19,
    fontWeight: "600",
  },
  section: {
    fontWeight: "800",
    color: colors.ink,
    fontSize: sizes.lg,
    marginTop: spacing.sm,
  },
  point: {
    flexDirection: "row",
    gap: spacing.md,
    borderTopWidth: 1,
    borderColor: colors.fieldBorder,
    paddingTop: spacing.md,
  },
  pointCopy: { flex: 1, gap: spacing.xs },
  name: { fontSize: sizes.md, fontWeight: "700", color: colors.ink },
});
