import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  FlatList,
  StyleSheet,
  TextInput,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { ShieldCheck, Search, ArrowLeft, X, SearchX } from "lucide-react-native";
import {
  ListUsersUseCase,
  mergeUniqueUserPages,
  UserPageRequestGuard,
} from "../../../core/application/admin/ListUsers.usecase";
import type { UserPageCursor } from "../../../core/application/admin/ListUsers.usecase";
import type { UserProfile } from "../../../core/domain/types";
import { userProfileService } from "../../../infrastructure/database/userProfileService";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { AndeanTheme } from "../../theme";
import { Banner, Button } from "../../components/ui";
import { ScreenShell, sheetStyles } from "../../components/layout";
import { UserCard } from "./UserCard";
import { UserDetailView } from "./UserDetailView";

interface UserManagementViewProps {
  onBack?: () => void;
}

type StateFilter = "all" | "active" | "blocked";
type RoleFilter = "all" | "user" | "admin";

const STATE_FILTERS: Array<{ key: StateFilter; label: string }> = [
  { key: "all", label: "Todos" },
  { key: "active", label: "Activos" },
  { key: "blocked", label: "Bloqueados" },
];

const ROLE_FILTERS: Array<{ key: RoleFilter; label: string }> = [
  { key: "all", label: "Todos" },
  { key: "user", label: "Usuarios" },
  { key: "admin", label: "Admins" },
];

/**
 * HU-10 C1-C2/T1 + T8 + T13 + T14 — Módulo "Gestión de usuarios" (solo admin).
 * Lista registrada + barra de búsqueda y filtros por estado/rol.
 * Sin `firebase/*` aquí: el case de uso filtra sobre el puerto del servicio.
 * Capas duales: cabecera en shell oscuro, controles y lista en hoja blanca.
 */
export const UserManagementView: React.FC<UserManagementViewProps> = ({
  onBack,
}) => {
  const { currentUser, isAdmin } = useAuth();
  const { width } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [debouncedTexto, setDebouncedTexto] = useState("");
  const [stateFilter, setStateFilter] = useState<StateFilter>("all");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const cursorRef = useRef<UserPageCursor | null>(null);
  const requestGuardRef = useRef(new UserPageRequestGuard());
  const retryRef = useRef<{ cursor: UserPageCursor | null; reset: boolean }>({
    cursor: null,
    reset: true,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedTexto(texto);
    }, 300);
    return () => clearTimeout(timer);
  }, [texto]);

  const loadPage = useCallback(
    async (
      cursor: UserPageCursor | null,
      reset: boolean,
      generation: number,
    ) => {
      const requestGuard = requestGuardRef.current;
      if (!requestGuard.begin(generation)) return;
      retryRef.current = { cursor, reset };
      if (reset) setLoading(true);
      else setLoadingMore(true);
      setError(null);
      try {
        const page = await ListUsersUseCase(
          { texto: debouncedTexto, state: stateFilter, role: roleFilter },
          { listUsersPage: (args) => userProfileService.listUsersPage(args) },
          cursor,
        );
        if (!requestGuard.isCurrent(generation)) return;
        cursorRef.current = page.cursor;
        setHasMore(page.hasMore);
        setUsers((current) => {
          return mergeUniqueUserPages(current, page.users, reset);
        });
      } catch (err: unknown) {
        if (requestGuard.isCurrent(generation)) {
          const message = err instanceof Error ? err.message : undefined;
          setError(
            message ??
              "No se pudo consultar el listado de usuarios. Reintenta con red.",
          );
        }
      } finally {
        requestGuard.end(generation);
        if (requestGuard.isCurrent(generation)) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [debouncedTexto, stateFilter, roleFilter],
  );

  useEffect(() => {
    if (!currentUser || !isAdmin) return;
    const generation = requestGuardRef.current.reset();
    cursorRef.current = null;
    setUsers([]);
    setHasMore(false);
    setError(null);
    setLoadingMore(false);
    void loadPage(null, true, generation);
    return () => {
      requestGuardRef.current.reset();
    };
  }, [loadPage, refreshVersion, currentUser?.uid, isAdmin]);

  const filtering = !!texto || stateFilter !== "all" || roleFilter !== "all";
  const clearFilters = () => {
    setTexto("");
    setDebouncedTexto("");
    setStateFilter("all");
    setRoleFilter("all");
    input.current?.focus();
  };

  const loadNextPage = () => {
    if (!hasMore || loading || loadingMore) return;
    void loadPage(cursorRef.current, false, requestGuardRef.current.current());
  };

  const retryPage = () => {
    void loadPage(
      retryRef.current.cursor,
      retryRef.current.reset,
      requestGuardRef.current.current(),
    );
  };

  // T13: guard defensivo. La entrada real la protege el Gate (tab solo admin).
  if (!currentUser || !isAdmin) {
    return (
      <View style={styles.guard}>
        <ShieldCheck size={26} color={AndeanTheme.colors.danger} />
        <Text style={styles.guardText}>
          La gestión de usuarios requiere permisos de administración.
        </Text>
      </View>
    );
  }

  if (selectedId) {
    return (
      <UserDetailView
        userId={selectedId}
        onBack={() => {
          setSelectedId(null);
          setRefreshVersion((version) => version + 1);
        }}
      />
    );
  }

  return (
    <ScreenShell
      body="none"
      header={
        <>
          <View style={styles.topBar}>
            {onBack ? (
              <Pressable
                onPress={onBack}
                style={({ pressed }) => [styles.back, pressed && styles.pressed]}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Volver al inicio"
              >
                <ArrowLeft size={18} color={AndeanTheme.colors.primaryLight} />
              </Pressable>
            ) : null}
            <View style={styles.badge}>
              <ShieldCheck size={12} color={AndeanTheme.colors.amberLight} />
              <Text style={styles.badgeText}>GESTIÓN DE USUARIOS</Text>
            </View>
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title} accessibilityRole="header">Usuarios registrados</Text>
            <Text style={styles.subtitle} accessibilityLiveRegion="polite">
              {loading || texto !== debouncedTexto ? "Buscando usuarios…" : error
                ? "No se pudo completar la consulta."
                : `${users.length}${hasMore ? "+" : ""} ${users.length === 1 && !hasMore ? "cuenta" : "cuentas"}${filtering ? " con estos filtros" : " en la lista"}`}
            </Text>
          </View>
        </>
      }
    >
      <FlatList
        data={users}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.controls}>
            {error ? (
              <View style={styles.errorRow}>
                <Banner tone="error" message={error} />
                <Pressable
                  onPress={retryPage}
                  accessibilityRole="button"
                  accessibilityLabel="Reintentar carga de usuarios"
                >
                  <Text style={styles.actionText}>Reintentar</Text>
                </Pressable>
              </View>
            ) : null}

            <View style={[styles.search, focused && styles.focus]}>
              <Search size={18} color={AndeanTheme.colors.fieldIcon} />
              <TextInput ref={input}
                style={[sheetStyles.searchInput, styles.input]}
                value={texto} maxLength={80} autoCorrect={false} autoCapitalize="none"
                onChangeText={setTexto} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
                placeholder="Nombre, alias o correo"
                placeholderTextColor={AndeanTheme.colors.fieldHint}
                returnKeyType="search" accessibilityLabel="Buscar usuarios"
              />
              {texto ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Limpiar búsqueda de usuarios"
                  onPress={() => { setTexto(""); setDebouncedTexto(""); input.current?.focus(); }}
                  style={({ pressed }) => [styles.clear, pressed && styles.pressed]}>
                  <X size={18} color={AndeanTheme.colors.inkSecondary} />
                </Pressable>
              ) : null}
            </View>
            <View style={[styles.filters, width >= 720 && styles.sideBySide]}>
              <UserFilter name="Estado" options={STATE_FILTERS} value={stateFilter} onSelect={setStateFilter} />
              <UserFilter name="Rol" options={ROLE_FILTERS} value={roleFilter} onSelect={setRoleFilter} />
            </View>
          </View>
        }
        keyExtractor={(item) => item.uid}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          loading ? (
            <View style={styles.center}>
              <ActivityIndicator color={AndeanTheme.colors.cta} />
              <Text style={sheetStyles.muted}>Cargando usuarios…</Text>
            </View>
          ) : error ? undefined : (
            <View style={styles.empty}>
              <SearchX size={29} color={AndeanTheme.colors.fieldIcon} />
              <Text style={styles.emptyTitle} accessibilityLiveRegion="polite">
                {hasMore ? "Sin coincidencias en esta página" : filtering ? "No encontramos usuarios" : "Aún no hay cuentas"}
              </Text>
              {filtering && !hasMore ? (
                <>
                  <Text style={styles.emptyCopy}>Prueba con otro nombre o amplía los filtros.</Text>
                  <Button title="Limpiar filtros" accessibilityLabel="Limpiar filtros de usuarios"
                    onPress={clearFilters} variant="outline-green" />
                </>
              ) : null}
              {hasMore ? (
                loadingMore ? (
                  <View
                    style={styles.loadingMore}
                    accessible
                    accessibilityLabel="Buscando más usuarios"
                  >
                    <ActivityIndicator color={AndeanTheme.colors.primaryDark} />
                    <Text style={sheetStyles.muted}>
                      Buscando más usuarios…
                    </Text>
                  </View>
                ) : (
                  <Pressable
                    onPress={loadNextPage}
                    accessibilityRole="button"
                    accessibilityLabel="Continuar buscando en más usuarios"
                  >
                    <Text style={styles.actionText}>
                      Continuar buscando en más usuarios
                    </Text>
                  </Pressable>
                )
              ) : null}
            </View>
          )
        }
        ListFooterComponent={
          users.length > 0 ? (
            <View style={styles.footer}>
              {hasMore ? (
                loadingMore ? (
                  <View
                    style={styles.loadingMore}
                    accessible
                    accessibilityLabel="Cargando más usuarios"
                  >
                    <ActivityIndicator color={AndeanTheme.colors.primaryDark} />
                    <Text style={sheetStyles.muted}>
                      Cargando más usuarios…
                    </Text>
                  </View>
                ) : (
                  <Pressable
                    onPress={loadNextPage}
                    accessibilityRole="button"
                    accessibilityLabel="Cargar más usuarios"
                  >
                    <Text style={styles.actionText}>Cargar más usuarios</Text>
                  </Pressable>
                )
              ) : (
                <Text
                  style={sheetStyles.muted}
                  accessibilityRole="text"
                  accessibilityLabel="Fin de la lista de usuarios"
                >
                  Llegaste al final de la lista.
                </Text>
              )}
            </View>
          ) : undefined
        }
        renderItem={({ item }) => (
          <UserCard user={item} onPress={() => setSelectedId(item.uid)} />
        )}
      />
    </ScreenShell>
  );
};

function UserFilter<T extends string>({ name, options, value, onSelect }: {
  name: string;
  options: Array<{ key: T; label: string }>;
  value: T;
  onSelect: (value: T) => void;
}) {
  return (
    <View style={styles.group}>
      <Text style={sheetStyles.fieldLabel}>{name}</Text>
      <View style={styles.choices}>
        {options.map(({ key, label }) => (
          <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: value === key }}
            accessibilityLabel={`Filtrar por ${name.toLowerCase()}: ${label}`}
            onPress={() => onSelect(key)}
            style={({ pressed }) => [styles.option, value === key && styles.chosen, pressed && styles.pressed]}>
            <Text style={[styles.optionText, value === key && styles.chosenText]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const { colors, spacing, borderRadius, touchTarget, typography: { sizes } } = AndeanTheme;
const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.field, borderRadius: borderRadius.md, borderWidth: 2, borderColor: colors.fieldBorder, paddingLeft: spacing.md, paddingRight: spacing.xs },
  input: { minHeight: touchTarget, minWidth: 0, outlineWidth: 0 },
  focus: { borderColor: colors.focus },
  clear: { minHeight: touchTarget, minWidth: touchTarget, justifyContent: "center", alignItems: "center" },
  filters: { gap: spacing.md },
  sideBySide: { flexDirection: "row" },
  group: { gap: spacing.xs, flexGrow: 1 },
  choices: { flexDirection: "row", backgroundColor: colors.field, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.fieldBorder },
  option: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: touchTarget, borderRadius: borderRadius.md },
  optionText: { fontSize: 12, color: colors.inkSecondary, textAlign: "center", fontWeight: "700" },
  chosen: { backgroundColor: colors.cta },
  chosenText: { color: colors.white },
  pressed: { opacity: 0.75 },
  emptyTitle: { fontWeight: "800", color: colors.ink, fontSize: sizes.lg, textAlign: "center" },
  emptyCopy: { fontSize: sizes.sm, textAlign: "center", color: colors.inkSecondary, marginBottom: spacing.sm },
  guard: {
    flex: 1,
    backgroundColor: AndeanTheme.colors.background,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 24,
  },
  guardText: {
    color: AndeanTheme.colors.textSecondary,
    fontSize: 12,
    textAlign: "center",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.xs,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: AndeanTheme.borderRadius.full,
  },
  badgeText: {
    color: AndeanTheme.colors.amberLight,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  titleBlock: { gap: 6 },
  title: {
    color: AndeanTheme.colors.white,
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  subtitle: {
    color: AndeanTheme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },

  back: {
    width: AndeanTheme.touchTarget,
    borderRadius: AndeanTheme.borderRadius.md,
    backgroundColor: AndeanTheme.colors.card,
    height: AndeanTheme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  controls: {
    gap: AndeanTheme.spacing.sm,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 32,
  },
  list: {
    paddingHorizontal: AndeanTheme.spacing.lg,
    maxWidth: 740,
    width: "100%",
    alignSelf: "center",
    gap: 10,
    paddingBottom: 32,
    flexGrow: 1,
  },
  empty: { paddingVertical: spacing.lg, gap: spacing.sm, alignItems: "center" },
  footer: { alignItems: "center", paddingVertical: 16 },
  loadingMore: { alignItems: "center", gap: 6 },
  errorRow: { gap: 8 },
  actionText: {
    color: AndeanTheme.colors.successText,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
    minHeight: touchTarget,
    paddingVertical: spacing.lg,
  },
});
