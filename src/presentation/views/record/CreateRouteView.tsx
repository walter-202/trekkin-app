import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView } from 'react-native';
import { Save, Undo2, Trash2 } from 'lucide-react-native';
import { PlanPointPicker } from '../../components/plan/PlanPointPicker';
import { Banner, Button } from '../../components/ui';
import { usePlanStore } from '../../../infrastructure/persistence/usePlanStore';
import type { PlannedPoint } from '../../../core/domain/plan';
import { AndeanTheme } from '../../theme';

/**
 * HU-07 T1/T2/T3/T4 — Crear una nueva ruta.
 * Mapa con selección de punto inicial provisional y destino, y guardado como borrador.
 * El nombre provisional de la ruta es obligatorio (feedback del equipo).
 */
interface CreateRouteViewProps {
  onSaved: () => void;
}

const WAYPOINT_NUDGE_DEG = 0.0002;

export const CreateRouteView: React.FC<CreateRouteViewProps> = ({ onSaved }) => {
  const plan = usePlanStore((s) => s.plan);
  const {
    setPoints,
    saveDraft,
    saving,
    setPlanMeta,
    undoLastWaypoint,
    clearWaypoints,
    moveWaypoint,
    error,
  } = usePlanStore();
  const [title, setTitle] = useState(plan?.title ?? '');
  const [start, setStart] = useState<PlannedPoint | null>(plan?.startPoint ?? null);
  const [end, setEnd] = useState<PlannedPoint | null>(plan?.endPoint ?? null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const waypoints = plan?.waypoints ?? [];

  const handleSave = async () => {
    setLocalError(null);
    const name = title.trim();
    if (!name) {
      setLocalError('Escribe el nombre provisional de la ruta para poder guardar el borrador.');
      return;
    }
    if (!start || !end) {
      setLocalError('Selecciona el punto inicial y el destino en el mapa.');
      return;
    }
    setPlanMeta({ title: name });
    const pointsOk = await setPoints(start, end);
    if (!pointsOk) return;
    const ok = await saveDraft();
    if (ok) onSaved();
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>NOMBRE PROVISIONAL DE LA RUTA *</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="Ej. Ruta del Diablo / Camino de la Muerte"
          placeholderTextColor={AndeanTheme.colors.fieldHint}
        />
      </View>

      <Text style={styles.help}>
        Toca el mapa para fijar el <Text style={styles.helpStart}>inicio provisional</Text> y el{' '}
        <Text style={styles.helpEnd}>destino provisional</Text> de la ruta.
      </Text>

      <PlanPointPicker
        start={start}
        end={end}
        onStartChange={setStart}
        onEndChange={setEnd}
      />

      {waypoints.length > 0 ? (
        <View style={styles.waypointsCard}>
          <View style={styles.waypointsHeader}>
            <Text style={styles.label}>PUNTOS INTERMEDIOS ({waypoints.length})</Text>
            <View style={styles.waypointHeaderActions}>
              <Pressable
                onPress={undoLastWaypoint}
                style={styles.wpToolBtn}
                accessibilityRole="button"
                accessibilityLabel="Deshacer último punto"
              >
                <Undo2 size={13} color={AndeanTheme.colors.inkSecondary} />
                <Text style={styles.wpToolText}>Deshacer</Text>
              </Pressable>
              <Pressable
                onPress={() => setConfirmClear(true)}
                style={styles.wpToolBtn}
                accessibilityRole="button"
                accessibilityLabel="Limpiar puntos intermedios"
              >
                <Trash2 size={13} color={AndeanTheme.colors.errorText} />
                <Text style={styles.wpClearText}>Limpiar</Text>
              </Pressable>
            </View>
          </View>
          {confirmClear ? (
            <View style={styles.confirmRow}>
              <Text style={styles.confirmText}>
                ¿Eliminar los {waypoints.length} puntos?
              </Text>
              <Pressable
                onPress={() => setConfirmClear(false)}
                style={styles.confirmCancelBtn}
                accessibilityRole="button"
              >
                <Text style={styles.wpToolText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  clearWaypoints();
                  setConfirmClear(false);
                }}
                style={styles.confirmDeleteBtn}
                accessibilityRole="button"
              >
                <Text style={styles.confirmDeleteText}>Confirmar</Text>
              </Pressable>
            </View>
          ) : null}
          {waypoints.map((wp, idx) => (
            <View key={`wp-${idx}`} style={styles.wpRow}>
              <Text style={styles.wpCoords}>
                #{idx + 1} · {wp.lat.toFixed(5)}, {wp.lng.toFixed(5)}
              </Text>
              <View style={styles.nudgeRow}>
                {(
                  [
                    ['N', WAYPOINT_NUDGE_DEG, 0],
                    ['S', -WAYPOINT_NUDGE_DEG, 0],
                    ['E', 0, WAYPOINT_NUDGE_DEG],
                    ['O', 0, -WAYPOINT_NUDGE_DEG],
                  ] as const
                ).map(([dir, dLat, dLng]) => (
                  <Pressable
                    key={dir}
                    onPress={() =>
                      moveWaypoint(idx, {
                        lat: Number((wp.lat + dLat).toFixed(6)),
                        lng: Number((wp.lng + dLng).toFixed(6)),
                      })
                    }
                    style={styles.nudgeBtn}
                    accessibilityRole="button"
                    accessibilityLabel={`Mover punto ${idx + 1} al ${dir}`}
                  >
                    <Text style={styles.nudgeText}>{dir}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {localError && <Text style={styles.error}>{localError}</Text>}
      {error ? <Banner tone="error" message={error} /> : null}

      <Button
        title="GUARDAR BORRADOR"
        onPress={handleSave}
        loading={saving}
        disabled={!start || !end}
        icon={<Save size={15} color={AndeanTheme.colors.white} />}
      />

      <Text style={styles.note}>
        Al guardar quedará en "Mis borradores" y podrás retomarlo sin perder la información.
      </Text>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  fieldGroup: { marginBottom: 2 },
  label: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: AndeanTheme.colors.fieldLabel,
    marginBottom: 6,
    paddingLeft: 4,
  },
  input: {
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: AndeanTheme.colors.ink,
    fontSize: 13,
  },
  help: { color: AndeanTheme.colors.inkSecondary, fontSize: 12, lineHeight: 17 },
  helpStart: { color: AndeanTheme.colors.primaryDark, fontWeight: '800' },
  helpEnd: { color: AndeanTheme.colors.amber, fontWeight: '800' },
  waypointsCard: {
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  waypointsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  waypointHeaderActions: { flexDirection: 'row', gap: 6 },
  wpToolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    backgroundColor: AndeanTheme.colors.sheet,
  },
  wpToolText: { fontSize: 11, fontWeight: '700', color: AndeanTheme.colors.inkSecondary },
  wpClearText: { fontSize: 11, fontWeight: '700', color: AndeanTheme.colors.errorText },
  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: AndeanTheme.colors.errorBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.errorBorder,
    borderRadius: 10,
    padding: 8,
  },
  confirmText: { flex: 1, fontSize: 11, color: AndeanTheme.colors.errorText, fontWeight: '700' },
  confirmCancelBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
  },
  confirmDeleteBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: AndeanTheme.colors.dangerDark,
  },
  confirmDeleteText: { fontSize: 11, fontWeight: '800', color: AndeanTheme.colors.white },
  wpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  wpCoords: { fontSize: 11, color: AndeanTheme.colors.inkSecondary, flex: 1 },
  nudgeRow: { flexDirection: 'row', gap: 4 },
  nudgeBtn: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    backgroundColor: AndeanTheme.colors.sheet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nudgeText: { fontSize: 10, fontWeight: '800', color: AndeanTheme.colors.ink },
  error: { color: AndeanTheme.colors.errorText, fontSize: 11 },
  note: { color: AndeanTheme.colors.fieldHint, fontSize: 11, textAlign: 'center' },
});