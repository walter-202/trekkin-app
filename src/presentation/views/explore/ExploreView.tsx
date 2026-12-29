import { CompareRoutes } from "./CompareRoutes";
import { Ridge } from "./RouteArtwork";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SearchX, Mountain, WifiOff } from "lucide-react-native";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import type { RouteModel } from "../../../core/domain/types";
import { AndeanTheme } from "../../theme";
import {
  Banner,
  EmptyState,
  Button,
  focusRouteTarget,
  routeBackId,
  routeCardId,
  runSharedViewTransition,
  supportsNativeViewTransition,
  useReducedMotion,
} from "../../components/ui";
import { CatalogControls } from "./CatalogFilters";
import { useRouteCatalog } from "./useRouteCatalog";
import { RouteCard } from "./RouteCard";
import { RouteDetailView } from "./RouteDetailView";

interface ExploreViewProps {
  onOpenDownloads: () => void;
  onDetailChange?: (open: boolean) => void;
  onBack?: () => void;
  onRequireAuth?: () => void;
  onStartActivity?: (route: RouteModel) => void;
  /**
   * HU-05 — Gate de auth para compartir desde el detalle interno: lleva a
   * Login conservando la ruta; al volver, el detalle reabre el ShareModal.
   */
  onRequireAuthForShare?: (routeId: string) => void;
  autoOpenShareRouteId?: string | null;
  onShareAutoOpened?: () => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  onBack,
  onOpenDownloads,
  onDetailChange,
  onRequireAuth,
  onStartActivity,
  onRequireAuthForShare,
  autoOpenShareRouteId,
  onShareAutoOpened,
}) => {
  const { isAuthenticated, isGuest, exitGuest } = useAuth();
  const reduced = useReducedMotion();
  const lastRoute = useRef<string | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<RouteModel | null>(null);
  const selectedId = selectedRoute?.id;
  const [transitioningId, setTransitioningId] = useState<string | null>(null);
  const [enteredViaVt, setEnteredViaVt] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const [comparing, setComparing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [compact, setCompact] = useState(false);
  useEffect(() => () => onDetailChange?.(false), [onDetailChange]);
  const columns =
    width / fontScale >= 1100 && !compact
      ? 3
      : width / fontScale >= 760
        ? 2
        : 1;
  const {
    results,
    catalogEmpty,
    filtered,
    filters,
    hasMore,
    loadMore,
    retry,
    setFilter,
    clear,
    phase,
  } = useRouteCatalog();

  useLayoutEffect(() => {
    if (selectedId) {
      lastRoute.current = selectedId;
      focusRouteTarget(routeBackId);
    } else if (lastRoute.current) {
      focusRouteTarget(routeCardId(lastRoute.current));
      lastRoute.current = null;
    }
  }, [selectedId]);

  function resetFilters() {
    setExpanded(false);
    clear();
  }

  function openRoute(routeId: string) {
    const matched = results.find((item) => item.id === routeId) ?? null;
    if (!matched) return;
    const willUseNativeVt = !reduced && supportsNativeViewTransition();
    runSharedViewTransition(
      () => {
        setEnteredViaVt(willUseNativeVt);
        onDetailChange?.(true);
        setSelectedRoute(matched);
      },
      {
        reducedMotion: reduced,
        direction: "forward",
        prepare: () => setTransitioningId(routeId),
        onFinished: () => setTransitioningId(null),
      },
    );
  }

  function closeRoute() {
    const closingId = selectedId;
    runSharedViewTransition(
      () => {
        setEnteredViaVt(false);
        onDetailChange?.(false);
        setSelectedRoute(null);
      },
      {
        reducedMotion: reduced,
        direction: "back",
        prepare: () => {
          if (closingId) setTransitioningId(closingId);
        },
        onFinished: () => setTransitioningId(null),
      },
    );
  }

  const detail = selectedId ? (
    <RouteDetailView
      routeId={selectedId}
      initialRoute={selectedRoute ?? undefined}
      skipEnterAnimation={enteredViaVt}
      onBack={closeRoute}
      onRequireAuth={onRequireAuth}
      onStartActivity={onStartActivity}
      onShareRequireAuth={onRequireAuthForShare}
      autoOpenShare={autoOpenShareRouteId === selectedId}
      onShareAutoOpened={onShareAutoOpened}
    />
  ) : null;

  const noMatches = phase === "ready" && !results.length && !hasMore;
  return (
    <>
      {detail}
      {comparing && (
        <CompareRoutes
          routes={results}
          more={hasMore ? loadMore : undefined}
          loading={phase === "loading"}
          close={() => setComparing(false)}
          onOpen={(id) => {
            setComparing(false);
            openRoute(id);
          }}
        />
      )}
      {/* Keep scroll, filters and loaded images for the reverse transition. */}
      <View
        style={[styles.screen, selectedId && styles.hidden]}
        aria-hidden={!!selectedId}
        importantForAccessibility={selectedId ? "no-hide-descendants" : "auto"}
      >
        <View style={styles.heading}>
          {!onBack && (
            <View pointerEvents="none" style={styles.ridge}>
              <Ridge />
            </View>
          )}
          <Text style={styles.title} accessibilityRole="header">
            Explorar rutas
          </Text>
          {onBack && (
            <Pressable
              onPress={onBack}
              style={styles.back}
              accessibilityRole="button"
              accessibilityLabel="Volver al inicio"
            >
              <Text style={styles.link}>Inicio</Text>
            </Pressable>
          )}
        </View>
        <View style={styles.sheet}>
          <FlatList
            key={columns}
            numColumns={columns}
            columnWrapperStyle={columns > 1 ? styles.columns : undefined}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            data={results}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={
              <CatalogControls
                onCompare={results.length >= 2 ? () => setComparing(true) : undefined}
                expanded={expanded}
                onExpand={() => setExpanded((open) => !open)}
                compact={compact}
                onToggle={() => setCompact((value) => !value)}
                value={filters}
                onChange={setFilter}
                filtered={filtered}
                onClear={resetFilters}
                count={
                  phase === "ready" || results.length
                    ? results.length
                    : undefined
                }
                hasMore={hasMore}
              />
            }
            renderItem={({ item }) => (
              <View
                style={
                  columns === 3
                    ? styles.third
                    : columns === 2
                      ? styles.half
                      : undefined
                }
              >
                <RouteCard
                  compact={compact}
                  route={item}
                  transitionActive={!selectedId && transitioningId === item.id}
                  onPress={openRoute}
                />
              </View>
            )}
            onEndReached={selectedId ? undefined : loadMore}
            onEndReachedThreshold={0.4}
            ListEmptyComponent={
              phase === "offline" ? (
                <EmptyState
                  icon={WifiOff}
                  title="Catálogo sin conexión"
                  description="Puedes abrir las rutas guardadas en este dispositivo."
                >
                  <Button title="Ver descargas" onPress={onOpenDownloads} />
                  <Button
                    title="Reintentar"
                    variant="outline-green"
                    onPress={retry}
                  />
                </EmptyState>
              ) : noMatches ? (
                <EmptyState
                  icon={catalogEmpty ? Mountain : SearchX}
                  title={
                    catalogEmpty
                      ? "No hay rutas disponibles"
                      : "Sin coincidencias"
                  }
                  description={
                    catalogEmpty
                      ? "Comprueba tu conexión o vuelve más tarde."
                      : "Prueba con otra región o limpia los filtros para ver todas las rutas."
                  }
                >
                  <Button
                    title={
                      catalogEmpty ? "Volver a cargar" : "Ver todas las rutas"
                    }
                    onPress={catalogEmpty ? retry : resetFilters}
                  />
                </EmptyState>
              ) : undefined
            }
            ListFooterComponent={
              <View style={styles.footer}>
                {phase === "loading" && (
                  <View style={styles.busy} accessibilityLiveRegion="polite">
                    <ActivityIndicator color={colors.successText} />
                    <Text style={styles.hint}>
                      {hasMore
                        ? "Cargando más rutas…"
                        : "Cargando rutas publicadas…"}
                    </Text>
                  </View>
                )}
                {phase === "error" && (
                  <View>
                    <Banner
                      tone="error"
                      message={
                        hasMore
                          ? "No se pudieron cargar más rutas. Revisa tu conexión."
                          : "No se pudo abrir el catálogo. Revisa tu conexión e inténtalo de nuevo."
                      }
                    />
                    <Button title="Reintentar" onPress={retry} />
                  </View>
                )}
                {hasMore && phase === "ready" && (
                  <Button
                    title="Cargar más rutas"
                    variant="outline-green"
                    onPress={loadMore}
                  />
                )}
                {!!results.length &&
                  !isAuthenticated &&
                  (onRequireAuth || isGuest) && (
                    <Button
                      title="Iniciar sesión / Crear cuenta"
                      variant="outline-green"
                      onPress={onRequireAuth ?? exitGuest}
                      accessibilityLabel="Iniciar sesión o crear cuenta"
                    />
                  )}
              </View>
            }
          />
        </View>
      </View>
    </>
  );
};

const {
  colors,
  spacing,
  borderRadius,
  typography: { sizes },
  touchTarget,
} = AndeanTheme;
const styles = StyleSheet.create({
  hidden: { display: "none" },
  screen: { flex: 1, backgroundColor: colors.background },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    alignSelf: "center",
    width: "100%",
    maxWidth: 1152,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  ridge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: "55%",
    height: "100%",
  },
  title: {
    flexShrink: 1,
    fontSize: sizes.xxl,
    letterSpacing: -0.6,
    fontWeight: "800",
    color: colors.white,
  },
  back: {
    minHeight: touchTarget,
    minWidth: touchTarget,
    justifyContent: "center",
  },
  link: { color: colors.primaryLight, fontSize: sizes.sm, fontWeight: "700" },
  sheet: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: colors.sheet,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
  },
  content: {
    maxWidth: 1152,
    alignSelf: "center",
    width: "100%",
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  columns: { columnGap: "2%" },
  third: { width: "32%" },
  half: { width: "49%" },
  hint: { fontSize: sizes.md, color: colors.inkSecondary, textAlign: "center" },
  footer: {
    gap: spacing.md,
    alignSelf: "center",
    width: "100%",
    maxWidth: 520,
  },
  busy: { alignItems: "center", paddingVertical: spacing.lg, gap: spacing.sm },
});
