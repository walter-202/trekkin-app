import React, { useRef, useState } from "react";
import { View, Text, StyleSheet, type ScrollView } from "react-native";
import { LogOut, Edit2, Lock } from "lucide-react-native";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { AndeanTheme } from "../../theme";
import { Banner, Button } from "../../components/ui";
import { ChangePasswordModal } from "./ChangePasswordModal";
import { AccountLayout, AccountEmail } from "./AccountLayout";

interface ProfileViewProps {
  onBack?: () => void;
  onOpenEdit: () => void;
  onOpenRecord?: () => void;
  onOpenDownloads?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ onBack, onOpenEdit }) => {
  const { currentUser, logout, isAdmin } = useAuth();
  const [changing, setChanging] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  if (!currentUser) return null;
  const leave = async () => {
    if (leaving) return;
    setLeaving(true);
    setFeedback("");
    try {
      await logout();
    } catch {
      setError("No se pudo cerrar la sesión. Vuelve a intentarlo.");
      setLeaving(false);
      scroll.current?.scrollTo({ y: 0, animated: false });
    }
  };
  return (
    <AccountLayout onBack={onBack} name={currentUser.displayName} admin={isAdmin} busy={leaving} scrollRef={scroll}
      alias={currentUser.username || currentUser.email.split("@")[0]}>
      {feedback ? <Banner tone="success" message={feedback} /> : null}
      {error ? <Banner tone="error" message={error} /> : null}
      <Text style={styles.heading} accessibilityRole="header">Datos de la cuenta</Text>
      <AccountEmail email={currentUser.email} />
      <Button title="Editar perfil" onPress={onOpenEdit} disabled={leaving}
        icon={<Edit2 size={17} color={colors.white} />} />
      <View style={styles.divider} />
      <Text style={styles.heading} accessibilityRole="header">Seguridad y sesión</Text>
      <Button title="Cambiar contraseña" variant="outline-muted" disabled={leaving}
        onPress={() => { setFeedback(""); setError(""); setChanging(true); }}
        icon={<Lock size={17} color={colors.inkSecondary} />} />
      <Button title="Cerrar sesión" variant="outline-danger" onPress={leave} loading={leaving}
        icon={<LogOut size={17} color={colors.errorText} />} />
      {changing && <ChangePasswordModal visible onClose={() => setChanging(false)}
        onSuccess={(message) => {
          setChanging(false);
          setFeedback(message);
          scroll.current?.scrollTo({ y: 0, animated: false });
        }} />}
    </AccountLayout>
  );
};
const { colors, spacing, typography } = AndeanTheme;
const styles = StyleSheet.create({
  heading: { fontSize: typography.sizes.lg, color: colors.ink, fontWeight: "800" },
  divider: { height: 1, backgroundColor: colors.fieldBorder, marginVertical: spacing.xs },
});
