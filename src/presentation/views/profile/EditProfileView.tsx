import React, { useEffect, useRef, useState } from "react";
import { Text, StyleSheet, type ScrollView, View } from "react-native";
import { User, AtSign, Check } from "lucide-react-native";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { AndeanTheme } from "../../theme";
import { Field, Banner, Button } from "../../components/ui";
import { UpdateProfileSchema } from "../../../core/domain/auth.schemas";
import { useAuthForm } from "../auth/useAuthForm";
import { AccountLayout, AccountEmail } from "./AccountLayout";

interface EditProfileViewProps {
  onBack: () => void;
  onSuccess?: () => void;
}

export const EditProfileView: React.FC<EditProfileViewProps> = ({ onBack, onSuccess }) => {
  const { currentUser, updateProfile, isAdmin } = useAuth();
  const [saved, setSaved] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const top = () => scroll.current?.scrollTo({ y: 0, animated: false });
  const initial = {
    displayName: currentUser?.displayName ?? "",
    username: currentUser?.username || currentUser?.email.split("@")[0] || "",
  };
  const { values, field, busy, message, errors, handleSubmit, change } = useAuthForm(
    UpdateProfileSchema, initial,
    { onSuccess: () => { setSaved(true); top(); }, onFailure: top },
    updateProfile,
    (error) => error instanceof Error ? error.message : "No se pudo actualizar tu perfil.",
  );
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(onSuccess ?? onBack, 1100);
    return () => clearTimeout(timer);
  }, [saved, onSuccess, onBack]);

  if (!currentUser) return null;
  const locked = busy || saved;
  const changed = values.displayName.trim() !== initial.displayName || values.username.trim() !== initial.username;
  const submit = () => { if (changed && !locked) void handleSubmit(); };
  return (
    <AccountLayout editing scrollRef={scroll} admin={isAdmin} busy={locked} onBack={onBack}
      name={values.displayName.trim() || initial.displayName} alias={values.username.trim() || initial.username}>
      {message ? <Banner tone="error" message={message} /> : null}
      {saved ? <Banner tone="success" message="Perfil actualizado correctamente." /> : null}
      <View>
        <Field {...field("displayName", "username")} label="Nombre completo" autoCapitalize="words"
          placeholder="Tu nombre completo" autoComplete="name" editable={!locked}
          icon={<User size={17} color={colors.fieldIcon} />} />
        <Field {...field("username")} label="Alias de usuario" autoCapitalize="none"
          onChangeText={(v) => change("username", v.replace(/^@/, ""))}
          placeholder="caminante_bolivia" autoComplete="username" editable={!locked}
          onSubmitEditing={submit} icon={<AtSign size={17} color={colors.fieldIcon} />} />
        {!errors.username && <Text style={styles.hint}>De 3 a 80 caracteres. Usa letras, números, puntos o guion bajo.</Text>}
      </View>
      <AccountEmail email={currentUser.email} />
      <Button title="Guardar cambios" onPress={submit} loading={busy} disabled={!changed || locked}
        icon={<Check size={17} color={colors.white} />} accessibilityLabel="Guardar cambios del perfil" />
      <Button title="Descartar" variant="outline-muted" disabled={locked}
        onPress={onBack} accessibilityLabel="Descartar cambios y volver" />
    </AccountLayout>
  );
};
const { colors, typography } = AndeanTheme;
const styles = StyleSheet.create({
  hint: { fontSize: typography.sizes.sm, lineHeight: 18, color: colors.inkSecondary },
});
