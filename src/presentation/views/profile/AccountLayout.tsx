import React from "react";
import { View, ScrollView, Text, StyleSheet, Pressable, KeyboardAvoidingView, Platform, useWindowDimensions } from "react-native";
import { ChevronLeft, ShieldCheck, LockKeyhole } from "lucide-react-native";
import { Contour } from "../auth/Contour";
import { AndeanTheme as theme } from "../../theme";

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

export function AccountLayout({ name, alias, admin, editing, busy, onBack, children, scrollRef }: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 360;
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.header}>
          <Contour />
          <View style={[styles.column, compact && styles.compact]}>
            <View style={styles.row}>
              {onBack && (
                <Pressable disabled={busy} onPress={onBack} accessibilityRole="button"
                  accessibilityLabel={editing ? "Descartar y volver" : "Volver"}
                  style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
                  <ChevronLeft size={21} color={colors.primaryLight} />
                </Pressable>
              )}
              <Text accessibilityRole="header" style={styles.title}>{editing ? "Editar perfil" : "Mi perfil"}</Text>
            </View>
            <View style={styles.row}>
              <View style={[styles.avatar, compact && styles.smallAvatar]}>
                <Text style={styles.initial}>{Array.from(name.trim())[0]?.toUpperCase() || "?"}</Text>
              </View>
              <View style={styles.identity}>
                <Text style={styles.name} numberOfLines={2}>{name}</Text>
                <Text style={styles.alias} numberOfLines={1}>@{alias}</Text>
                <View style={styles.role}>
                  <ShieldCheck size={14} color={admin ? colors.amberLight : colors.primaryLight} />
                  <Text style={[styles.roleText, admin && styles.admin]}>{admin ? "ADMINISTRADOR" : "SENDERISTA"}</Text>
                </View>
              </View>
            </View>
          </View>
        </View>
        <View style={styles.sheet}>
          <View style={[styles.column, compact && styles.compact]}>{children}</View>
        </View>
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
      <Text style={styles.value} selectable accessibilityLabel={`Correo electrónico (solo lectura) · ${email}`}>{email}</Text>
    </View>
  );
}

const { colors, spacing, typography: { sizes }, borderRadius } = theme;
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1 },
  header: { paddingTop: spacing.sm, paddingBottom: spacing.xl },
  column: { width: "100%", alignSelf: "center", maxWidth: 580, paddingHorizontal: spacing.xl, gap: spacing.lg },
  compact: { paddingHorizontal: spacing.lg, gap: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  back: { width: theme.touchTarget, height: theme.touchTarget, borderRadius: borderRadius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.borderLight, alignItems: "center", justifyContent: "center" },
  pressed: { backgroundColor: colors.cardElevated },
  title: { fontWeight: "700", fontSize: sizes.md, color: colors.text },
  avatar: { width: 72, height: 72, borderRadius: borderRadius.full, borderWidth: 2, borderColor: colors.primaryDark, backgroundColor: colors.cta, alignItems: "center", justifyContent: "center" },
  smallAvatar: { width: 60, height: 60 },
  initial: { fontSize: sizes.xxl, fontWeight: "800", color: colors.white },
  identity: { flex: 1, minWidth: 0, gap: spacing.xs },
  name: { fontSize: sizes.xl, color: colors.text, fontWeight: "800" },
  alias: { color: colors.textSecondary, fontSize: sizes.sm },
  role: { marginTop: spacing.xs, flexDirection: "row", alignItems: "center", gap: spacing.xs },
  roleText: { color: colors.primaryLight, fontSize: sizes.xs, fontWeight: "800", letterSpacing: 1 },
  admin: { color: colors.amberLight },
  sheet: { flexGrow: 1, paddingVertical: spacing.xl, backgroundColor: colors.sheet, borderTopLeftRadius: borderRadius.xl, borderTopRightRadius: borderRadius.xl },
  emailBox: { padding: spacing.md, borderColor: colors.fieldBorder, backgroundColor: colors.field, borderRadius: borderRadius.md, borderWidth: 1, gap: spacing.sm },
  labelRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs, justifyContent: "space-between", flexWrap: "wrap" },
  emailLabel: { color: colors.inkSecondary, fontWeight: "700", fontSize: sizes.sm },
  lock: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  readonly: { color: colors.fieldLabel, fontSize: sizes.xs },
  value: { color: colors.ink, fontSize: sizes.md, fontWeight: "600" },
});
