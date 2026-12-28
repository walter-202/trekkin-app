import React from "react";
import { Brand } from "./AppNavigation";
import { useReducedMotion } from "../ui/useReducedMotion";
import {
  useWindowDimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Activity,
  Compass,
  HardDrive,
  History,
  LocateFixed,
  Lock,
  LogIn,
  MapPinned,
  ShieldCheck,
  User,
  X,
  type LucideIcon,
} from "lucide-react-native";
import type { UserProfile } from "../../../core/domain/types";
import { AndeanTheme as theme } from "../../theme";

const {
  colors,
  spacing,
  typography: { sizes },
  borderRadius,
} = theme;

const destinations = {
  inicio: [
    Compass,
    "Explorar rutas",
    "Catálogo de montaña",
    "Ir al catálogo de rutas",
  ],
  record: [
    MapPinned,
    "Planificar ruta",
    "Borradores y puntos de paso",
    "Planificar nueva ruta",
  ],
  "free-record": [
    LocateFixed,
    "Grabar ruta",
    "Desde tu ubicación actual",
    "Grabar ruta desde mi ubicación",
  ],
  actividad: [
    Activity,
    "Actividad GPS",
    "Seguimiento en vivo",
    "Seguimiento GPS y realizar ruta",
  ],
  historial: [
    History,
    "Historial",
    "Recorridos realizados",
    "Ver historial de actividades",
  ],
  descargas: [
    HardDrive,
    "Descargas",
    "Rutas sin conexión",
    "Ver rutas descargadas offline",
  ],
  perfil: [User, "Mi perfil", "Datos y sesión", "Ir a mi perfil"],
  login: [
    LogIn,
    "Iniciar sesión",
    "Accede o crea tu cuenta",
    "Iniciar sesión o registrarse",
  ],
  usuarios: [
    ShieldCheck,
    "Gestión de usuarios",
    "Roles, bloqueos e historial",
    "Gestión de usuarios y roles",
  ],
} satisfies Record<string, [LucideIcon, string, string, string]>;

export type DrawerRoute = keyof typeof destinations;

interface DrawerProps {
  open: boolean;
  active?: DrawerRoute;
  currentUser: UserProfile | null;
  isAdmin: boolean;
  onNavigate: (route: DrawerRoute) => void;
  onClose: () => void;
}

export const Drawer: React.FC<DrawerProps> = ({
  open,
  active,
  currentUser,
  isAdmin,
  onNavigate,
  onClose,
}) => {
  const compact = useWindowDimensions().height < 700;
  const reduceMotion = useReducedMotion();
  const routes: DrawerRoute[] = [
    "inicio",
    "record",
    "free-record",
    "actividad",
    "historial",
    "descargas",
    currentUser ? "perfil" : "login",
  ];
  if (isAdmin) routes.push("usuarios");

  return (
    <Modal
      visible={open}
      transparent
      animationType={reduceMotion ? "none" : "fade"}
      onRequestClose={onClose}
      accessibilityLabel="Menú de navegación"
    >
      <View
        style={styles.overlay}
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
      >
        <SafeAreaView style={styles.panel}>
          <View style={styles.header}>
            <View style={styles.copy}><Brand /></View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Cerrar menú"
            >
              <X size={20} color={colors.text} />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={styles.items}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.userBox}>
              <View style={styles.avatar}>
                <Text style={styles.initial}>
                  {(currentUser?.displayName || "V").charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.copy}>
                <Text style={styles.title} numberOfLines={2}>
                  {currentUser?.displayName ?? "Visitante"}
                </Text>
                {currentUser?.username ? (
                  <Text style={styles.sub} numberOfLines={1}>
                    @{currentUser.username}
                  </Text>
                ) : null}
                {currentUser ? (
                  <Text style={styles.role}>
                    {isAdmin ? "ADMINISTRADOR" : "SENDERISTA"}
                  </Text>
                ) : (
                  <Text style={styles.sub}>
                    El candado indica que necesitas iniciar sesión.
                  </Text>
                )}
              </View>
            </View>
            {routes.map((route) => {
              const [Icon, title, detail, label] = destinations[route];
              const selected = route === active;
              const locked =
                !currentUser &&
                !["inicio", "descargas", "login"].includes(route);
              const tint =
                selected || route === "login"
                  ? colors.primaryLight
                  : colors.textSecondary;
              return (
                <Pressable
                  key={route}
                  onPress={() => {
                    onClose();
                    onNavigate(route);
                  }}
                  style={({ pressed }) => [
                    styles.item,
                    selected && styles.selected,
                    route === "login" && styles.signIn,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityHint={
                    locked ? "Requiere iniciar sesión" : detail
                  }
                  accessibilityState={{ selected }}
                >
                  <Icon size={20} color={tint} />
                  <View style={styles.copy}>
                    <Text style={[styles.title, selected && styles.highlight]}>
                      {title}
                    </Text>
                    {!compact ? <Text style={styles.sub}>{detail}</Text> : null}
                  </View>
                  {locked ? (
                    <Lock color={colors.textSecondary} size={15} />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </SafeAreaView>
        <Pressable
          accessible={false}
          focusable={false}
          tabIndex={-1}
          style={styles.backdrop}
          onPress={onClose}
        />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, flexDirection: "row", backgroundColor: colors.overlay },
  backdrop: { flex: 1 },
  panel: { width: 324, maxWidth: "86%", backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  brand: {
    flex: 1,
    color: colors.text,
    fontSize: sizes.sm,
    fontWeight: "800",
    letterSpacing: 1,
  },
  close: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: borderRadius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
  },
  items: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.xs },
  userBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.card,
    marginBottom: spacing.md,
  },
  avatar: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: borderRadius.full,
    backgroundColor: colors.cardElevated,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  initial: {
    color: colors.primaryLight,
    fontSize: sizes.lg,
    fontWeight: "800",
  },
  copy: { flex: 1, gap: spacing.xs },
  role: {
    color: colors.primaryLight,
    fontSize: sizes.xs,
    fontWeight: "800",
    letterSpacing: 1,
  },
  item: {
    minHeight: theme.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderColor: "transparent",
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  selected: {
    backgroundColor: colors.cardElevated,
    borderColor: colors.borderLight,
  },
  signIn: {
    borderColor: colors.borderLight,
    backgroundColor: colors.card,
    marginTop: spacing.sm,
  },
  pressed: { backgroundColor: colors.border },
  title: { color: colors.text, fontSize: sizes.md, fontWeight: "700" },
  highlight: { color: colors.primaryLight },
  sub: {
    color: colors.textSecondary,
    fontSize: sizes.sm,
    lineHeight: sizes.lg,
  },
});
