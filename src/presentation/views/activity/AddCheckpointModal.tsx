import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActionSurface, Button, Dialog } from "../../components/ui";
import {
  Linking,
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  Image,
} from "react-native";
import { Camera, ImagePlus, X } from "lucide-react-native";
import { CHECKPOINT_CATEGORY_VALUES } from "../../../core/domain/activity.schemas";
import type { CheckpointCategory, Coordinates } from "../../../core/domain/types";
import { CameraCapture } from "./CameraCapture";
import { photoService, type PhotoResult } from "../../../infrastructure/media/photoService";
import type { AddCheckpointInput } from "../../../core/application/activity/AddCheckpoint.usecase";
import type { RestoredCheckpoint } from "../../../infrastructure/media/photoPicker";
import { AndeanTheme } from "../../theme";

const CATEGORY_LABEL: Record<CheckpointCategory, string> = {
  agua: "Agua",
  camping: "Camping",
  peligro: "Peligro",
  vista: "Vista",
  descanso: "Descanso",
  flora_fauna: "Flora/fauna",
  refugio: "Refugio",
};

interface AddCheckpointModalProps {
  activityId: string;
  userId: string;
  position: Coordinates | null;
  onClose: () => void;
  onSubmit: (input: AddCheckpointInput) => Promise<boolean>;
}

export function AddCheckpointModal(props: AddCheckpointModalProps) {
  const { activityId, userId, position, onClose } = props;
  const [restored, setRestored] = useState<RestoredCheckpoint | null>(null);
  const pending = useRef<Promise<RestoredCheckpoint | null> | null>(null);
  useEffect(() => {
    let active = true;
    // Only consume the native result once, including on Strict Mode effect replay.
    pending.current ??= photoService.recover(activityId, userId);
    void pending.current.then((result) => { if (active && result) setRestored(result); });
    return () => { active = false; };
  }, [activityId, userId]);

  const point = restored?.draft ?? position;
  if (!point) return null;
  return <CheckpointForm {...props} position={point} restored={restored} onClose={() => {
    setRestored(null);
    onClose();
  }} />;
}

type FormProps = AddCheckpointModalProps & {
  position: Coordinates;
  restored: RestoredCheckpoint | null;
};

const CheckpointForm: React.FC<FormProps> = ({
  onClose, onSubmit, position, restored, activityId, userId,
}) => {
  const [name, setName] = useState(restored?.draft.name ?? "");
  const [category, setCategory] = useState<CheckpointCategory>(restored?.draft.category ?? "vista");
  const [notes, setNotes] = useState(restored?.draft.notes ?? "");
  const [photo, setPhoto] = useState<PhotoResult | null>(restored?.photo ?? null);
  const [needsSettings, setNeedsSettings] = useState(false);
  const draft = { activityId, userId, name, notes, category, lat: position.lat, lng: position.lng };
  const [cameraOpen, setCameraOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(
    restored && !restored.photo ? "Se recuperó la parada sin foto. Puedes volver a tomarla o usar la galería." : null,
  );
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  useEffect(() => () => photo?.release?.(), [photo]);

  const busy = saving || picking || cameraOpen;
  const canSave = !busy && name.trim().length > 0;
  const handleClose = () => {
    if (cameraOpen) setCameraOpen(false);
    else if (!saving) onClose();
  };

  const handlePhoto = useCallback((result: PhotoResult | null, message?: string, settings = false) => {
    if (!active.current) {
      result?.release?.();
      return;
    }
    setCameraOpen(false);
    setPicking(false);
    setNeedsSettings(settings);
    setError(message ?? null);
    setPhoto(result);
  }, []);

  const handlePickPhoto = async () => {
    if (busy) return;
    setPicking(true);
    setError(null);
    try {
      handlePhoto(await photoService.pickFromLibrary(draft));
    } catch {
      handlePhoto(null, "No se pudo abrir la imagen. Elige otra foto de la galería.");
    }
  };

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      const ok = await photoService.saveWithCheckpoint(photo, (photoUrl) =>
        onSubmit({ lat: position.lat, lng: position.lng, name: name.trim(), category, notes: notes.trim() || undefined, photoUrl }),
      );
      if (ok) {
        onClose();
      } else {
        setError("No se pudo registrar la parada.");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Datos de parada inválidos.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      transparent
      onRequestClose={handleClose}
    >
      <View style={styles.overlay}>
        <ScrollView
          style={styles.card}
          contentContainerStyle={styles.cardContent}
          keyboardShouldPersistTaps="handled"
        >
          {cameraOpen ? (
            <CameraCapture draft={draft} onResult={handlePhoto} />
          ) : (
            <>
              <Text style={styles.title} accessibilityRole="header">Nueva parada</Text>
              <Text style={styles.hint}>
                Se guarda en tu posición GPS actual. Nombre y categoría son
                obligatorios.
              </Text>

              <Text style={styles.label}>NOMBRE</Text>
              <TextInput
                editable={!busy}
                value={name}
                onChangeText={setName}
                placeholder="Vertiente, mirador…"
                placeholderTextColor={AndeanTheme.colors.fieldHint}
                style={styles.input}
                maxLength={100}
                accessibilityLabel="Nombre de la parada"
              />

              <Text style={styles.label}>CATEGORÍA</Text>
              <View style={styles.chips}>
                {CHECKPOINT_CATEGORY_VALUES.map((id) => {
                  const active = category === id;
                  return (
                    <ActionSurface
                      key={id}
                      disabled={busy}
                      onPress={() => setCategory(id)}
                      style={[styles.chip, active && styles.chipActive]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {CATEGORY_LABEL[id]}
                      </Text>
                    </ActionSurface>
                  );
                })}
              </View>

              <Text style={styles.label}>NOTA (OPCIONAL)</Text>
              <TextInput
                editable={!busy}
                value={notes}
                onChangeText={setNotes}
                placeholder="Agua filtrable, viento fuerte…"
                placeholderTextColor={AndeanTheme.colors.fieldHint}
                style={[styles.input, styles.notes]}
                maxLength={1000}
                multiline
                accessibilityLabel="Nota de la parada"
              />

              <Text style={styles.label}>FOTO (OPCIONAL)</Text>
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              {needsSettings && (
                <Button
                  title="Abrir ajustes de cámara"
                  variant="outline-green"
                  disabled={busy}
                  onPress={() => void Linking.openSettings().catch(() =>
                    setError("Abre Ajustes del dispositivo y permite a Trekkin usar la cámara."),
                  )}
                />
              )}
              {photo ? (
                <View style={styles.photoPreview}>
                  <Image
                    source={{ uri: photo.uri }}
                    style={styles.photoImage}
                    resizeMode="contain"
                    accessibilityLabel="Foto adjunta a la parada"
                  />
                  <ActionSurface
                    disabled={busy}
                    onPress={() => handlePhoto(null)}
                    style={styles.photoRemove}
                    accessibilityRole="button"
                    accessibilityLabel="Quitar foto adjunta"
                    hitSlop={8}
                  >
                    <X size={14} color={AndeanTheme.colors.white} />
                  </ActionSurface>
                </View>
              ) : (
                <View style={styles.photoActions}>
                  <ActionSurface
                    onPress={() => setCameraOpen(true)}
                    disabled={busy}
                    style={({ pressed }) => [styles.photoBtn, pressed && styles.chipActive, busy && styles.saveDisabled]}
                    accessibilityRole="button"
                    accessibilityLabel="Tomar foto con la cámara"
                  >
                    <Camera size={14} color={AndeanTheme.colors.inkSecondary} />
                    <Text style={styles.photoBtnText}>
                      CÁMARA
                    </Text>
                  </ActionSurface>
                  <ActionSurface
                    onPress={handlePickPhoto}
                    disabled={busy}
                    style={({ pressed }) => [styles.photoBtn, pressed && styles.chipActive, busy && styles.saveDisabled]}
                    accessibilityRole="button"
                    accessibilityLabel="Elegir foto de la galería"
                  >
                    <ImagePlus size={14} color={AndeanTheme.colors.inkSecondary} />
                    <Text style={styles.photoBtnText}>{picking ? "ABRIENDO…" : "GALERÍA"}</Text>
                  </ActionSurface>
                </View>
              )}
              <Text style={styles.hint}>La foto queda guardada en el dispositivo junto a la parada.</Text>

              <View style={styles.actions}>
                <ActionSurface
                  disabled={saving}
                  onPress={handleClose}
                  style={styles.cancelBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.cancelText}>CANCELAR</Text>
                </ActionSurface>
                <ActionSurface
                  onPress={handleSave}
                  disabled={!canSave}
                  style={[
                    styles.saveBtn,
                    !canSave && styles.saveDisabled,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Guardar parada"
                >
                  <Text style={styles.saveText}>{saving ? "GUARDANDO…" : "GUARDAR"}</Text>
                </ActionSurface>
              </View>
            </>
          )}
        </ScrollView>
      </View>
    </Dialog>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: AndeanTheme.colors.overlay,
    justifyContent: "center",
    padding: AndeanTheme.spacing.lg,
    alignItems: "center",
  },
  card: {
    maxHeight: "96%",
    width: "100%",
    maxWidth: 480,
    flexGrow: 0,
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 20,
  },
  cardContent: { padding: AndeanTheme.spacing.lg, gap: AndeanTheme.spacing.sm },
  title: { color: AndeanTheme.colors.ink, fontSize: AndeanTheme.typography.sizes.lg, fontWeight: "900" },
  hint: { color: AndeanTheme.colors.inkSecondary, fontSize: 12, lineHeight: 17, marginBottom: 4 },
  label: {
    color: AndeanTheme.colors.fieldLabel,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginTop: 6,
  },
  input: {
    minHeight: AndeanTheme.touchTarget,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: AndeanTheme.colors.ink,
    fontSize: AndeanTheme.typography.sizes.input,
  },
  notes: { minHeight: 72, textAlignVertical: "top" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    justifyContent: "center",
    minHeight: AndeanTheme.touchTarget,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    backgroundColor: AndeanTheme.colors.field,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipActive: { borderColor: AndeanTheme.colors.successBorder, backgroundColor: AndeanTheme.colors.successBg },
  chipText: { color: AndeanTheme.colors.inkSecondary, fontSize: 12, fontWeight: "700" },
  chipTextActive: { color: AndeanTheme.colors.successText },
  error: { color: AndeanTheme.colors.errorText, fontSize: AndeanTheme.typography.sizes.sm, lineHeight: 18 },
  photoActions: { flexDirection: "row", gap: 10 },
  photoBtn: {
    minHeight: AndeanTheme.touchTarget,
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    paddingVertical: 10,
  },
  photoBtnText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    fontWeight: "800",
  },
  photoPreview: {
    position: "relative",
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
  },
  photoImage: { width: "100%", height: 148, backgroundColor: AndeanTheme.colors.background },
  photoRemove: {
    position: "absolute",
    top: 8,
    right: 8,
    width: AndeanTheme.touchTarget,
    height: AndeanTheme.touchTarget,
    borderRadius: AndeanTheme.borderRadius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: AndeanTheme.colors.overlay,
  },
  actions: { flexDirection: "row", gap: 10, marginTop: 10 },
  cancelBtn: {
    minHeight: AndeanTheme.touchTarget,
    flex: 1,
    alignItems: "center",
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 14,
    paddingVertical: 12,
  },
  cancelText: { color: AndeanTheme.colors.inkSecondary, fontSize: 12, fontWeight: "800" },
  saveBtn: {
    minHeight: AndeanTheme.touchTarget,
    flex: 1,
    alignItems: "center",
    backgroundColor: AndeanTheme.colors.cta,
    borderRadius: 14,
    paddingVertical: 12,
  },
  saveDisabled: { opacity: 0.4 },
  saveText: { color: AndeanTheme.colors.white, fontSize: 12, fontWeight: "800" },
});
