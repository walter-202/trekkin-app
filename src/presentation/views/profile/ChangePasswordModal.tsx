import React, { useEffect, useState } from "react";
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
import { ChangePasswordSchema } from "../../../core/domain/auth.schemas";
import { AndeanTheme } from "../../theme";
import { Banner, Button, Field } from "../../components/ui";

interface ChangePasswordModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

type FieldKey = "currentPassword" | "newPassword" | "confirmPassword";

/** HU-02 (BK-042) — Modal delgado para cambiar contraseña con reautenticación. */
export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  visible,
  onClose,
  onSuccess,
}) => {
  const { changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<FieldKey, string>>
  >({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFieldErrors({});
      setErrorMsg(null);
      setSaving(false);
    }
  }, [visible]);

  const handleClose = () => {
    if (saving) return;
    onClose();
  };

  const handleSave = async () => {
    setErrorMsg(null);
    const validation = ChangePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!validation.success) {
      const mapped: Partial<Record<FieldKey, string>> = {};
      for (const issue of validation.error.issues) {
        const key = issue.path[0] as FieldKey;
        if (key && !mapped[key]) mapped[key] = issue.message;
      }
      setFieldErrors(mapped);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      await changePassword(validation.data);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onSuccess("Contraseña actualizada correctamente.");
    } catch (err: any) {
      setErrorMsg(
        err?.message || "No se pudo actualizar la contraseña. Intenta nuevamente.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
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
              <Text style={styles.title}>Cambiar contraseña</Text>
            </View>
            <Pressable
              onPress={handleClose}
              disabled={saving}
              style={styles.closeBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Cerrar modal de cambio de contraseña"
            >
              <X size={18} color={AndeanTheme.colors.fieldHint} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
          >
            {errorMsg ? <Banner tone="error" message={errorMsg} /> : null}

            <Field
              label="Contraseña Actual"
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="Tu contraseña actual"
              error={fieldErrors.currentPassword}
              icon={<Lock size={17} color={AndeanTheme.colors.fieldIcon} />}
              secureTextEntry
              autoCapitalize="none"
            />
            <Field
              label="Nueva Contraseña"
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="Mínimo 8 caracteres"
              error={fieldErrors.newPassword}
              icon={<Lock size={17} color={AndeanTheme.colors.fieldIcon} />}
              secureTextEntry
              autoCapitalize="none"
            />
            <Field
              label="Confirmar Nueva Contraseña"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Repite la nueva contraseña"
              error={fieldErrors.confirmPassword}
              icon={<Lock size={17} color={AndeanTheme.colors.fieldIcon} />}
              secureTextEntry
              autoCapitalize="none"
            />

            <View style={styles.actions}>
              <Button
                title={saving ? "ACTUALIZANDO…" : "ACTUALIZAR CONTRASEÑA"}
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
    color: AndeanTheme.colors.primaryDark,
  },
  title: {
    fontSize: 20,
    fontWeight: "900",
    color: AndeanTheme.colors.ink,
  },
  closeBtn: {
    width: 36,
    height: 36,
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
