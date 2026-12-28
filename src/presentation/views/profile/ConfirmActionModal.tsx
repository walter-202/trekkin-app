import React from "react";
import {
  Modal,
  View,
  Text,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { ShieldAlert } from "lucide-react-native";
import { AndeanTheme } from "../../theme";
import { useReducedMotion } from "../../components/ui/useReducedMotion";

/**
 * HU-10 C3-C10/T4 — Modal de confirmación reusable para acciones de cuenta
 * (Bloquear / Desbloquear / Cambiar rol). Previene acciones accidentales.
 */
interface ConfirmActionModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  tone: "danger" | "primary";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  visible,
  title,
  message,
  confirmLabel,
  tone,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  const danger = tone === "danger";
  const reduceMotion = useReducedMotion();

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? "none" : "fade"}
      onRequestClose={() => { if (!loading) onCancel(); }}
    >
      <View style={styles.overlay} accessibilityViewIsModal>
        <ScrollView style={styles.card} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={[styles.iconWrap, danger && styles.iconWrapDanger]}>
            <ShieldAlert
              size={18}
              color={
                danger
                  ? AndeanTheme.colors.danger
                  : AndeanTheme.colors.successText
              }
            />
          </View>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.actions}>
            <Pressable
              onPress={onCancel}
              disabled={loading}
              style={({ pressed }) => [
                styles.cancelBtn,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Cancelar operación"
            >
              <Text style={styles.cancelText}>Cancelar</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              disabled={loading}
              style={({ pressed }) => [
                styles.confirmBtn,
                danger && styles.confirmBtnDanger,
                pressed && styles.pressed,
                loading && styles.disabled,
              ]}
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
              accessibilityState={{ disabled: loading, busy: loading }}
            >
              {loading ? (
                <ActivityIndicator color={AndeanTheme.colors.white} size="small" />
              ) : (
                <Text style={styles.confirmText}>{confirmLabel}</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: AndeanTheme.colors.overlay,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: AndeanTheme.borderRadius.xl,
    maxHeight: "95%",
    flexGrow: 0,
  },
  body: {
    padding: 20,
    alignItems: "center",
    gap: 10,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: AndeanTheme.borderRadius.full,
    backgroundColor: AndeanTheme.colors.successBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.successBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  iconWrapDanger: {
    backgroundColor: AndeanTheme.colors.errorBg,
    borderColor: AndeanTheme.colors.errorBorder,
  },
  title: {
    color: AndeanTheme.colors.ink,
    fontSize: 16,
    fontWeight: "900",
    textAlign: "center",
  },
  message: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
    width: "100%",
  },
  cancelBtn: {
    flex: 1,
    minHeight: AndeanTheme.touchTarget,
    borderRadius: AndeanTheme.borderRadius.md,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    backgroundColor: AndeanTheme.colors.field,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 13,
    textAlign: "center",
    fontWeight: "800",
  },
  confirmBtn: {
    flex: 1,
    minHeight: AndeanTheme.touchTarget,
    borderRadius: AndeanTheme.borderRadius.md,
    backgroundColor: AndeanTheme.colors.cta,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmBtnDanger: { backgroundColor: AndeanTheme.colors.dangerDark },
  confirmText: {
    color: AndeanTheme.colors.white,
    fontSize: 13,
    textAlign: "center",
    fontWeight: "800",
  },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
});
