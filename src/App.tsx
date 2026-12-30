import React, { useEffect, useRef, useState } from "react";
// Registers the Expo TaskManager callback at bundle load for headless launches.
import "./infrastructure/location/backgroundLocationTask";
import {
  StyleSheet,
  useWindowDimensions,
  View,
  Text,
  type Pressable,
  ActivityIndicator,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as Linking from "expo-linking";
import { AppNavigation, Brand, RecordingShortcut, tabId } from "./presentation/components/nav/AppNavigation";
import { Menu, LogIn } from "lucide-react-native";
import { AuthProvider, useAuth } from "./infrastructure/auth/AuthContext";
import { AuthView } from "./presentation/views/auth/AuthView";
import { ProfileView, EditProfileView } from "./presentation/views/profile";
import { ExploreView } from "./presentation/views/explore/ExploreView";
import { RouteDetailView } from "./presentation/views/explore/RouteDetailView";
import { IncomingGpxProvider } from "./presentation/components/plan/IncomingGpxProvider";
import { RecordView } from "./presentation/views/record/RecordView";
import { FreeRecordView } from "./presentation/views/record/FreeRecordView";
import { UserManagementView } from "./presentation/views/profile/UserManagementView";
import { DownloadsView } from "./presentation/views/downloads/DownloadsView";
import { useActivitySync } from "./presentation/views/activity/useActivitySync";
import { useRecordingLifecycle } from "./presentation/views/activity/useRecordingLifecycle";
import { ActivityView } from "./presentation/views/activity/ActivityView";
import { HistoryHubView } from "./presentation/views/activity/HistoryHubView";
import { Drawer, type DrawerRoute } from "./presentation/components/nav/Drawer";
import { ActionSurface, Banner, FadeSlideIn, focusRouteTarget, ROUTE_TRANSITION_IDS } from "./presentation/components/ui";
import { AndeanTheme } from "./presentation/theme";
import { clearRouteLink, watchRouteLinks } from "./infrastructure/share/routeLinks";
import { parseShareLink } from "./core/domain/share.schemas";
import type { OfflineRoute } from "./core/domain/offline";
import type { RouteModel } from "./core/domain/types";
import { useActivityStore } from "./infrastructure/persistence/useActivityStore";

type Screen =
  | "explore"
  | "profile"
  | "edit-profile"
  | "record"
  | "free-record"
  | "users"
  | "downloads"
  | "activity"
  | "history";

const destinations = {
  inicio: "explore",
  record: "record",
  "free-record": "free-record",
  actividad: "activity",
  historial: "history",
  descargas: "downloads",
  perfil: "profile",
  usuarios: "users",
} satisfies Record<Exclude<DrawerRoute, "login">, Screen>;

const menuFor: Record<Screen, DrawerRoute> = {
  explore: "inicio",
  profile: "perfil",
  "edit-profile": "perfil",
  record: "record",
  "free-record": "free-record",
  users: "usuarios",
  downloads: "descargas",
  activity: "actividad",
  history: "historial",
};

type AuthIntent =
  | { kind: "login"; fromMenu?: boolean }
  | { kind: "navigate"; screen: Screen; fromMenu: boolean }
  | { kind: "share" | "start"; routeId: string };

const accessHints: Partial<Record<Screen, string>> = {
  record: "Inicia sesión para planificar una ruta y guardar tus borradores.",
  "free-record": "Inicia sesión para grabar un recorrido desde tu ubicación.",
  history: "Inicia sesión para consultar tus recorridos y tu progreso.",
  activity: "Inicia sesión para seguir una ruta con GPS.",
  profile: "Inicia sesión para ver y editar tu perfil.",
};

function Gate() {
  const { currentUser, loading, isAdmin, isGuest, continueAsGuest } = useAuth();
  const menuButton = useRef<React.ComponentRef<typeof Pressable>>(null);
  const [screen, setScreen] = useState<Screen>("explore");
  const [pendingRouteId, setPendingRouteId] = useState<string | null>(null);
  const [pendingStart, setPendingStart] = useState<string | OfflineRoute | null>(
    null,
  );
  const [pendingShareRouteId, setPendingShareRouteId] = useState<string | null>(
    null,
  );
  const [authIntent, setAuthIntent] = useState<AuthIntent | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [catalogKey, setCatalogKey] = useState(0);
  const [startError, setStartError] = useState<string | null>(null);
  const [nested, setNested] = useState(false);
  const { width, height, fontScale } = useWindowDimensions();
  const wide = width / fontScale >= 920;
  const showShortcuts = !authIntent && !pendingRouteId && !nested &&
    ["explore", "history", "profile", "downloads", "record"].includes(screen);
  const uid = currentUser?.uid;
  const userName = currentUser?.displayName;
  const previousUid = useRef(uid);
  useRecordingLifecycle(uid, loading);
  useActivitySync(loading ? undefined : uid);

  useEffect(() => {
    if (loading) return;
    if (!uid && !isGuest) continueAsGuest();
    // Firebase también emite una sesión provisional durante el registro.
    if (previousUid.current && previousUid.current !== uid && !authIntent) {
      setScreen("explore");
      setPendingRouteId(null);
      setPendingStart(null);
      setPendingShareRouteId(null);
      setStartError(null);
      setDrawerOpen(false);
      setCatalogKey((k) => k + 1);
    }
    previousUid.current = uid;
  }, [loading, uid, isGuest, continueAsGuest, authIntent]);

  // La entrada directa y la reanudación tras el acceso comparten la misma
  // comprobación de sesión. Nunca reemplazar una grabación en curso o pausada.
  useEffect(() => {
    if (!uid || !pendingStart || authIntent) return;
    let cancelled = false;
    const prepare = async () => {
      const restored = await useActivityStore.getState().restoreLiveSession();
      if (cancelled) return;
      const store = useActivityStore.getState();
      if (restored && store.live?.userId !== uid) {
        setStartError(
          "Hay una actividad en curso en otra cuenta de este dispositivo.",
        );
        return;
      }
      if (
        !restored &&
        !(await store.startRoute(uid, userName ?? "", pendingStart))
      ) {
        if (!cancelled)
          setStartError(
            useActivityStore.getState().error ?? "No se pudo preparar la ruta. Vuelve a intentarlo.",
          );
        return;
      }
      if (!cancelled) {
        setPendingRouteId(null);
        setScreen("activity");
      }
    };
    void prepare()
      .catch(() => {
        if (!cancelled)
          setStartError(
            "No se pudo recuperar la actividad. Inténtalo de nuevo.",
          );
      })
      .finally(() => {
        if (!cancelled) setPendingStart(null);
      });
    return () => {
      cancelled = true;
    };
  }, [uid, userName, pendingStart, authIntent]);

  // HU-05 C7 — Resolver enlaces compartidos r/{routeId}
  useEffect(() => {
    const handleUrl = (url: string) => {
      const parsed = parseShareLink(url);
      if (!parsed) return;
      setDrawerOpen(false);
      setPendingStart(null);
      setPendingShareRouteId(null);
      setStartError(null);
      setAuthIntent(null);
      setPendingRouteId(parsed.routeId);
      setScreen("explore");
    };
    Linking.getInitialURL()
      .then((url) => {
        if (url) handleUrl(url);
      })
      .catch(() => {});
    return watchRouteLinks(handleUrl, () => {
      setPendingRouteId(null);
      setPendingShareRouteId(null);
    });
  }, []);

  // Retain the address through login and clear it only when leaving a shared detail.
  const previousLink = useRef<string | null>(null);
  useEffect(() => {
    if (previousLink.current && !pendingRouteId) clearRouteLink();
    previousLink.current = pendingRouteId;
  }, [pendingRouteId]);

  const requestLogin = () => setAuthIntent({ kind: "login" });

  const handleNavigate = (route: DrawerRoute, fromMenu = false) => {
    if (route === "login")
      return setAuthIntent({ kind: "login", fromMenu: true });
    const session = useActivityStore.getState().live;
    const hasSession = session && session.userId === uid &&
      (session.phase === "in_progress" || session.phase === "paused");
    const target = route === "free-record" && hasSession ? "activity" : destinations[route];
    if (target === "users" && !isAdmin) return;
    if (!currentUser && target !== "explore" && target !== "downloads") {
      setAuthIntent({ kind: "navigate", screen: target, fromMenu });
      return;
    }
    setPendingRouteId(null);
    setPendingStart(null);
    setPendingShareRouteId(null);
    setStartError(null);
    if (target === "explore") setCatalogKey((k) => k + 1);
    setScreen(target);
  };

  const cancelAuth = () => {
    setAuthIntent(null);
    if (authIntent?.kind !== "navigate" && authIntent?.kind !== "login") return;
    if (authIntent.fromMenu) {
      requestAnimationFrame(() => menuButton.current?.focus());
    } else if (authIntent.kind === "navigate") {
      // El diálogo oculta las pestañas. Restaurar el foco una vez montadas.
      const id = tabId(menuFor[authIntent.screen]);
      requestAnimationFrame(() => focusRouteTarget(id));
    }
  };

  const handleAuthSuccess = () => {
    if (authIntent?.kind === "navigate") {
      setPendingRouteId(null);
      setScreen(authIntent.screen);
    } else if (authIntent?.kind === "share") {
      setPendingShareRouteId(authIntent.routeId);
    } else if (authIntent?.kind === "start") {
      setPendingStart(authIntent.routeId);
    }
    setAuthIntent(null);
  };

  const handleShareRequireAuth = (routeId: string) =>
    setAuthIntent({ kind: "share", routeId });
  const openPreparedActivity = () => handleNavigate("actividad");
  const handleStartActivity = (route: RouteModel) => {
    setStartError(null);
    if (currentUser) setPendingStart(route.id);
    else setAuthIntent({ kind: "start", routeId: route.id });
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={AndeanTheme.colors.primary} />
        <Text style={styles.loadingText} accessibilityLiveRegion="polite">
          Preparando Trekkin…
        </Text>
      </View>
    );
  }

  // Vista activa principal
  let mainContent: React.ReactNode;
  if (pendingRouteId) {
    mainContent = (
      <RouteDetailView
        routeId={pendingRouteId}
        onBack={() => {
          setPendingRouteId(null);
          setPendingShareRouteId(null);
        }}
        onRequireAuth={requestLogin}
        onShareRequireAuth={handleShareRequireAuth}
        autoOpenShare={pendingShareRouteId === pendingRouteId}
        onShareAutoOpened={() => setPendingShareRouteId(null)}
        onStartActivity={handleStartActivity}
      />
    );
  } else if (screen === "record" && currentUser) {
    mainContent = <RecordView onRepeatReady={openPreparedActivity} onEditingChange={setNested} onClose={() => setScreen("explore")} />;
  } else if (screen === "free-record" && currentUser) {
    mainContent = <FreeRecordView onRepeatReady={openPreparedActivity} onClose={() => setScreen("explore")} />;
  } else if (screen === "activity" && currentUser) {
    mainContent = <ActivityView onClose={() => setScreen("explore")} />;
  } else if (screen === "history" && currentUser) {
    mainContent = <HistoryHubView onRepeatReady={openPreparedActivity} onDetailChange={setNested} onExplore={() => handleNavigate("inicio")} onClose={() => setScreen("explore")} />;
  } else if (screen === "downloads") {
    mainContent = (
      <DownloadsView
        onDetailChange={setNested}
        onBack={() => setScreen("explore")}
        onStart={currentUser ? (pack) => {
          setStartError(null);
          setPendingStart(pack);
        } : undefined}
      />
    );
  } else if (screen === "users" && isAdmin) {
    mainContent = <UserManagementView onBack={() => setScreen("explore")} />;
  } else if (screen === "profile" && currentUser) {
    mainContent = (
      <ProfileView
        onBack={() => setScreen("explore")}
        onOpenEdit={() => setScreen("edit-profile")}
        onOpenRecord={() => setScreen("record")}
        onOpenDownloads={() => setScreen("downloads")}
      />
    );
  } else if (screen === "edit-profile" && currentUser) {
    mainContent = (
      <EditProfileView
        onBack={() => setScreen("profile")}
        onSuccess={() => setScreen("profile")}
      />
    );
  } else {
    mainContent = (
      <ExploreView
        key={catalogKey}
        onOpenDownloads={() => handleNavigate("descargas")}
        onDetailChange={setNested}
        onRequireAuth={requestLogin}
        onStartActivity={handleStartActivity}
        onRequireAuthForShare={handleShareRequireAuth}
        autoOpenShareRouteId={pendingShareRouteId}
        onShareAutoOpened={() => setPendingShareRouteId(null)}
      />
    );
  }

  return (
    <View style={styles.gate}>
      {/* Top Header Bar con menú hamburguesa, branding y acceso a perfil */}
      <View
        testID={ROUTE_TRANSITION_IDS.header}
        style={[styles.topBar, wide && styles.wideBar]}
      >
        <ActionSurface dark
          ref={menuButton}
          onPress={() => setDrawerOpen(true)}
          style={({ pressed, hovered }) => [
            styles.burgerBtn,
            hovered && styles.hovered,
            pressed && styles.pressed,
          ]}
          accessibilityState={{ expanded: drawerOpen }}
          accessibilityRole="button"
          accessibilityLabel="Abrir menú de navegación"
          hitSlop={8}
        >
          <Menu size={20} color={AndeanTheme.colors.text} />
        </ActionSurface>

        <Brand />
        {wide && (
          <AppNavigation wide guest={!currentUser} active={showShortcuts ? menuFor[screen] : undefined} onNavigate={handleNavigate} />
        )}

        {currentUser ? (
          <ActionSurface dark
            onPress={() => handleNavigate("perfil")}
            style={({ pressed, hovered }) => [
              styles.accountBtn,
              hovered && styles.hovered,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Ver mi perfil"
          >
            <View style={styles.avatar}>
              <Text style={styles.initial}>{(currentUser.displayName ?? "").trim().charAt(0).toUpperCase() || "T"}</Text>
            </View>
            {width / fontScale > 365 && <Text style={styles.accountText} numberOfLines={1}>
              {(currentUser.displayName ?? "").trim().split(" ")[0]}
            </Text>}
          </ActionSurface>
        ) : (
          <ActionSurface dark
            onPress={requestLogin}
            style={({ pressed, hovered }) => [
              styles.accountBtn,
              hovered && styles.hovered,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Iniciar sesión o registrarse"
          >
            <LogIn size={16} color={AndeanTheme.colors.primaryLight} />
            <Text style={styles.accountText}>Entrar</Text>
          </ActionSurface>
        )}
      </View>

      {/* Contenido principal */}
      {screen !== "activity" && screen !== "free-record" && !(screen === "record" && nested) &&
        <RecordingShortcut uid={uid} onReturn={() => handleNavigate("actividad")} />}
      <IncomingGpxProvider
        onPlan={showShortcuts && !drawerOpen && !pendingStart && screen !== "record"
          ? () => handleNavigate("record") : undefined}
      >
        <FadeSlideIn key={screen} style={styles.content} offset={4} duration={160}>
          {startError ? <Banner tone="error" message={startError} /> : null}
          {pendingStart ? (
            <Text style={styles.loadingText} accessibilityLiveRegion="polite">
              Preparando recorrido…
            </Text>
          ) : null}
          {mainContent}
        </FadeSlideIn>
      </IncomingGpxProvider>
      {!wide && showShortcuts && height >= 540 && fontScale <= 1.3 && (
        <AppNavigation guest={!currentUser} active={menuFor[screen]} onNavigate={handleNavigate} />
      )}

      {/* Drawer lateral */}
      {authIntent ? (
        <AuthView
          onBack={cancelAuth}
          onSuccess={handleAuthSuccess}
          sharing={authIntent.kind === "share"}
          destinationHint={
            authIntent.kind === "navigate" ? accessHints[authIntent.screen]
              : authIntent.kind === "start" ? accessHints.activity : undefined
          }
        />
      ) : null}
      {!authIntent ? (
        <Drawer
          open={drawerOpen}
          active={menuFor[screen]}
          currentUser={currentUser}
          isAdmin={isAdmin}
          onNavigate={(route) => handleNavigate(route, true)}
          onClose={() => setDrawerOpen(false)}
        />
      ) : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <SafeAreaView
          style={styles.container}
          edges={["top", "left", "right", "bottom"]}
        >
          <StatusBar style="light" />
          <Gate />
        </SafeAreaView>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: AndeanTheme.colors.background },
  gate: { flex: 1 },
  content: { flex: 1 },
  center: {
    flex: 1,
    backgroundColor: AndeanTheme.colors.background,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: {
    color: AndeanTheme.colors.textSecondary,
    fontSize: AndeanTheme.typography.sizes.sm,
    padding: AndeanTheme.spacing.sm,
    textAlign: "center",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: AndeanTheme.spacing.md,
    paddingVertical: AndeanTheme.spacing.sm,
    backgroundColor: AndeanTheme.colors.backgroundSecondary,
    borderBottomWidth: 1,
    borderBottomColor: AndeanTheme.colors.border,
    gap: AndeanTheme.spacing.sm,
  },
  burgerBtn: {
    width: AndeanTheme.touchTarget,
    height: AndeanTheme.touchTarget,
    borderRadius: AndeanTheme.borderRadius.md,
    backgroundColor: AndeanTheme.colors.card,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  wideBar: { paddingHorizontal: AndeanTheme.spacing.xl, gap: AndeanTheme.spacing.lg, justifyContent: "flex-start" },
  avatar: { width: 27, height: 27, alignItems: "center", justifyContent: "center",
    backgroundColor: AndeanTheme.colors.cta, borderRadius: AndeanTheme.borderRadius.full },
  initial: { color: AndeanTheme.colors.primaryLight, fontSize: 14, fontWeight: "800" },
  accountBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: AndeanTheme.touchTarget,
    gap: AndeanTheme.spacing.xs,
    paddingHorizontal: AndeanTheme.spacing.sm,
    maxWidth: 120,
    backgroundColor: AndeanTheme.colors.card,
    borderColor: AndeanTheme.colors.border,
    borderWidth: 1,
    borderRadius: AndeanTheme.borderRadius.md,
  },
  accountText: {
    flexShrink: 1,
    color: AndeanTheme.colors.text,
    fontSize: AndeanTheme.typography.sizes.sm,
    fontWeight: "700",
  },
  hovered: {
    backgroundColor: AndeanTheme.colors.cardElevated,
    borderColor: AndeanTheme.colors.borderLight,
  },
  pressed: { backgroundColor: AndeanTheme.colors.cardElevated },

});
