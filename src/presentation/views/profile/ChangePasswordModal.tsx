import React, { useRef } from "react";
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from "react-native";
import { Lock, X } from "lucide-react-native";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { useAuthForm } from "../auth/useAuthForm";
import { ChangePasswordSchema } from "../../../core/domain/auth.schemas";
import { AndeanTheme } from "../../theme";
import { Banner, Button, Field } from "../../components/ui";
import { useReducedMotion } from "../../components/ui/useReducedMotion";

interface ChangePasswordModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}
/** HU-02 (BK-042) — Modal delgado para cambiar contraseña con reautenticación. */
export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  visible,
  onClose,
  onSuccess,
}) => {
  const { changePassword } = useAuth();
  const reduceMotion = useReducedMotion();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { field, handleSubmit: handleSave, busy: saving, message: errorMsg } = useAuthForm(
    ChangePasswordSchema, { currentPassword: "", newPassword: "", confirmPassword: "" },
    {
      onSuccess: () => onSuccess("Contraseña actualizada correctamente."),
      onFailure: () => scroll.current?.scrollTo({ y: 0, animated: false }),
    },
    changePassword,
    (error) => error instanceof Error ? error.message : "No se pudo actualizar la contraseña. Inténtalo de nuevo.",
  );
  const handleClose = () => { if (!saving) onClose(); };

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? "none" : "fade"}
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.overlay}
      >
        <View style={styles.card} accessibilityViewIsModal>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.eyebrow}>SEGURIDAD DE CUENTA</Text>
              <Text accessibilityRole="header" style={styles.title}>Cambiar contraseña</Text>
            </View>
            <Pressable
              onPress={handleClose}
              disabled={saving}
              style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Cerrar modal de cambio de contraseña"
            >
              <X size={18} color={AndeanTheme.colors.fieldHint} />
            </Pressable>
          </View>

          <ScrollView
            ref={scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
          >
            {errorMsg ? <Banner tone="error" message={errorMsg} /> : null}

            <Field
              label="Contraseña Actual"
              {...field("currentPassword", "newPassword")}
              autoComplete="current-password"
              placeholder="Tu contraseña actual"
              icon={<Lock size={17} color={AndeanTheme.colors.fieldIcon} />}
              secureTextEntry
              autoCapitalize="none"
            />
            <Field
              label="Nueva Contraseña"
              {...field("newPassword", "confirmPassword")}
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              icon={<Lock size={17} color={AndeanTheme.colors.fieldIcon} />}
              secureTextEntry
              autoCapitalize="none"
            />
            <Field
              label="Confirmar Nueva Contraseña"
              {...field("confirmPassword")}
              autoComplete="new-password"
              placeholder="Repite la contraseña"
              icon={<Lock size={17} color={AndeanTheme.colors.fieldIcon} />}
              secureTextEntry
              autoCapitalize="none"
            />

            <View style={styles.actions}>
              <Button
                title="Guardar contraseña"
                onPress={handleSave}
                loading={saving}
                disabled={saving}
                accessibilityLabel="Guardar nueva contraseña"
              />
              <Button
                title="Cancelar"
                variant="outline-muted"
                onPress={handleClose}
                disabled={saving}
                accessibilityLabel="Cancelar cambio de contraseña"
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: AndeanTheme.colors.overlay,
    alignItems: "center",
    justifyContent: "center",
    padding: AndeanTheme.spacing.lg,
  },
  card: {
    width: "100%",
    maxWidth: 440,
    maxHeight: "90%",
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: AndeanTheme.borderRadius.xl,
    padding: AndeanTheme.spacing.lg,
    gap: AndeanTheme.spacing.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: AndeanTheme.spacing.md,
  },
  headerText: {
    flex: 1,
    gap: 4,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: AndeanTheme.colors.successText,
  },
  title: {
    fontSize: 20,
    fontWeight: "900",
    color: AndeanTheme.colors.ink,
  },
  pressed: { backgroundColor: AndeanTheme.colors.successBg },
  closeBtn: {
    width: AndeanTheme.touchTarget,
    height: AndeanTheme.touchTarget,
    borderRadius: AndeanTheme.borderRadius.md,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    paddingTop: AndeanTheme.spacing.xs,
  },
  actions: {
    gap: AndeanTheme.spacing.sm,
    marginTop: AndeanTheme.spacing.xs,
  },
});
