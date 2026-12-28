import React, { useState } from "react";
import {
  View,
  ScrollView,
  Text,
  StyleSheet,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from "react-native";
import { ChevronLeft, ShieldCheck, LockKeyhole } from "lucide-react-native";
import { Contour } from "../auth/Contour";
import { AndeanTheme as theme } from "../../theme";
import { FadeSlideIn } from "../../components/ui";

interface Props {
  name: string;
  alias: string;
  admin: boolean;
  editing?: boolean;
  busy?: boolean;
  onBack?: () => void;
  children: React.ReactNode;
  scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>>;
}

export function AccountLayout({
  name,
  alias,
  admin,
  editing,
  busy,
  onBack,
  children,
  scrollRef,
}: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const wide = width >= 860;
  const [backHover, setBackHover] = useState(false);

  const identityHeader = (
    <View style={[styles.header, wide && styles.side]}>
      <Contour />
      <View style={[styles.column, compact && styles.compact, wide && styles.sideInner]}>
        <View style={styles.row}>
          {onBack && (
            <Pressable
              disabled={busy}
              onPress={onBack}
              onHoverIn={() => setBackHover(true)}
              onHoverOut={() => setBackHover(false)}
              accessibilityRole="button"
              accessibilityLabel={editing ? "Descartar y volver" : "Volver"}
              style={({ pressed }) => [
                styles.back,
                backHover && styles.backHover,
                pressed && styles.pressed,
              ]}
            >
              <ChevronLeft size={21} color={colors.primaryLight} />
            </Pressable>
          )}
          <Text accessibilityRole="header" style={styles.title}>
            {editing ? "Editar perfil" : "Mi perfil"}
          </Text>
        </View>
        <View style={wide ? styles.wideIdentity : styles.row}>
          <View
            style={[
              styles.avatar,
              compact && styles.smallAvatar,
              wide && styles.wideAvatar,
            ]}
          >
            <Text style={[styles.initial, wide && styles.wideInitial]}>
              {Array.from(name.trim())[0]?.toUpperCase() || "?"}
            </Text>
          </View>
          <View style={styles.identity}>
            <Text style={[styles.name, wide && styles.wideName]} numberOfLines={2}>
              {name}
            </Text>
            <Text style={styles.alias} numberOfLines={1}>
              @{alias}
            </Text>
            <View style={styles.role}>
              <ShieldCheck
                size={14}
                color={admin ? colors.amberLight : colors.primaryLight}
              />
              <Text style={[styles.roleText, admin && styles.admin]}>
                {admin ? "Administrador" : "Senderista"}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );

  const sheetPane = (
    <View style={[styles.sheet, wide && styles.sheetWide]}>
      <View style={[styles.column, compact && styles.compact, wide && styles.sheetWideInner]}>
        {children}
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, wide && styles.desktop]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {wide ? (
          <FadeSlideIn duration={200} offset={8} style={styles.shell}>
            {identityHeader}
            {sheetPane}
          </FadeSlideIn>
        ) : (
          <>
            {identityHeader}
            {sheetPane}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function AccountEmail({ email }: { email: string }) {
  return (
    <View style={styles.emailBox}>
      <View style={styles.labelRow}>
        <Text style={styles.emailLabel}>Correo electrónico</Text>
        <View style={styles.lock}>
          <LockKeyhole size={13} color={colors.fieldLabel} />
          <Text style={styles.readonly}>Solo lectura</Text>
        </View>
      </View>
      <Text
        style={styles.value}
        selectable
        accessibilityLabel={`Correo electrónico (solo lectura) · ${email}`}
      >
        {email}
      </Text>
    </View>
  );
}

const {
  colors,
  spacing,
  typography: { sizes },
  borderRadius,
} = theme;
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1 },
  desktop: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  shell: {
    width: "100%",
    maxWidth: 920,
    flexDirection: "row",
    borderRadius: borderRadius.xl,
    overflow: "hidden",
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.28,
    shadowRadius: 30,
    elevation: 10,
  },
  header: { paddingTop: spacing.sm, paddingBottom: spacing.xl },
  side: {
    flex: 0.85,
    paddingTop: 0,
    paddingBottom: 0,
    backgroundColor: colors.backgroundSecondary,
    overflow: "hidden",
  },
  sideInner: {
    maxWidth: undefined,
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.xxl,
    justifyContent: "space-between",
    flex: 1,
    gap: spacing.xl,
  },
  column: {
    width: "100%",
    alignSelf: "center",
    maxWidth: 580,
    paddingHorizontal: spacing.xl,
    gap: spacing.lg,
  },
  compact: { paddingHorizontal: spacing.lg, gap: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  wideIdentity: { gap: spacing.md },
  back: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: borderRadius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  backHover: {
    backgroundColor: colors.cardElevated,
    borderColor: colors.primaryLight,
  },
  pressed: { backgroundColor: colors.cardElevated },
  title: { fontWeight: "700", fontSize: sizes.md, color: colors.text },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: borderRadius.full,
    borderWidth: 2,
    borderColor: colors.primaryDark,
    backgroundColor: colors.cta,
    alignItems: "center",
    justifyContent: "center",
  },
  wideAvatar: { width: 84, height: 84 },
  smallAvatar: { width: 60, height: 60 },
  initial: { fontSize: sizes.xxl, fontWeight: "800", color: colors.white },
  wideInitial: { fontSize: 32 },
  identity: { flex: 1, minWidth: 0, gap: spacing.xs },
  name: { fontSize: sizes.xl, color: colors.text, fontWeight: "800" },
  wideName: { fontSize: 26, letterSpacing: -0.4 },
  alias: { color: colors.textSecondary, fontSize: sizes.sm },
  role: {
    marginTop: spacing.xs,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: spacing.xs,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: borderRadius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  roleText: {
    color: colors.primaryLight,
    fontSize: 12,
    fontWeight: "700",
  },
  admin: { color: colors.amberLight },
  sheet: {
    flexGrow: 1,
    paddingVertical: spacing.xl,
    backgroundColor: colors.sheet,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
  },
  sheetWide: {
    flex: 1.15,
    flexGrow: 1.15,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    paddingVertical: spacing.xxl,
    justifyContent: "center",
  },
  sheetWideInner: {
    maxWidth: 480,
    paddingHorizontal: spacing.xxl,
  },
  emailBox: {
    padding: spacing.md,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.field,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    gap: spacing.sm,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    justifyContent: "space-between",
    flexWrap: "wrap",
  },
  emailLabel: {
    color: colors.inkSecondary,
    fontWeight: "700",
    fontSize: sizes.sm,
  },
  lock: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  readonly: { color: colors.fieldLabel, fontSize: sizes.xs },
  value: { color: colors.ink, fontSize: sizes.md, fontWeight: "600" },
});
