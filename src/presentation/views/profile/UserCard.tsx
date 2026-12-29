import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { ActionSurface } from "../../components/ui";
import { ChevronRight } from "lucide-react-native";
import type { UserProfile } from "../../../core/domain/types";
import { AndeanTheme } from "../../theme";

export const UserCard: React.FC<{
  user: UserProfile;
  onPress: () => void;
}> = ({ user, onPress }) => {
  const blocked = user.isBlocked;
  const handle = user.username || user.email.split("@")[0];
  const admin = user.role === "admin";
  const role = admin ? "Administrador" : "Usuario";
  const state = blocked ? "Bloqueado" : "Activo";
  return (
    <ActionSurface
      feedbackMode="card"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint={`${handle}, ${role}, ${state}`}
      accessibilityLabel={`Ver detalle de ${user.displayName}`}
    >
      <View style={[styles.avatar, admin && styles.adminAvatar]}>
        <Text style={[styles.initial, admin && styles.admin]}>{Array.from(user.displayName.trim())[0]?.toUpperCase() || "?"}</Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>{user.displayName}</Text>
        <Text style={styles.alias} numberOfLines={1}>@{handle}</Text>
        <Text style={styles.email} numberOfLines={1}>{user.email}</Text>
        <View style={styles.meta}>
          <Text style={[styles.role, admin && styles.admin]}>{role}</Text>
          <Text style={[styles.status, blocked && styles.blocked]}>{state}</Text>
        </View>
      </View>
      <ChevronRight size={18} color={colors.fieldIcon} />
    </ActionSurface>
  );
};
const { colors, borderRadius, spacing, typography: { sizes } } = AndeanTheme;
const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.sheet,
    borderWidth: 1, borderColor: colors.fieldBorder, borderRadius: borderRadius.lg, padding: spacing.md },
  pressed: { backgroundColor: colors.successBg, borderColor: colors.focus },
  avatar: { width: 38, height: 38, alignSelf: "flex-start", borderRadius: borderRadius.full, backgroundColor: colors.successBg, alignItems: "center", justifyContent: "center" },
  initial: { color: colors.successText, fontSize: sizes.md, fontWeight: "800" },
  adminAvatar: { backgroundColor: colors.warningBg },
  body: { flex: 1, minWidth: 0, gap: spacing.xs },
  name: { color: colors.ink, fontSize: sizes.md, fontWeight: "800" },
  alias: { color: colors.inkSecondary, fontSize: sizes.sm },
  email: { color: colors.fieldHint, fontSize: sizes.sm },
  meta: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
  role: { color: colors.inkSecondary, fontSize: sizes.sm, fontWeight: "700" },
  admin: { color: colors.warningText },
  status: { color: colors.successText, backgroundColor: colors.successBg, fontSize: 12, fontWeight: "700", borderRadius: borderRadius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  blocked: { color: colors.errorText, backgroundColor: colors.errorBg },
});
