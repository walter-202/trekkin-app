import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Save, CheckCircle2, ChevronRight, Pin, Undo2, Trash2 } from 'lucide-react-native';
import { PlanPointPicker } from '../../components/plan/PlanPointPicker';
import { Button } from '../../components/ui';
import { usePlanStore } from '../../../infrastructure/persistence/usePlanStore';
import type { PlannedPoint } from '../../../core/domain/plan';
import type { RouteDifficulty } from '../../../core/domain/types';
import { AndeanTheme } from '../../theme';

/**
 * HU-07 T7 — Modificar la planificación antes de iniciar la ruta.
 * Permite editar título, dificultad y los puntos provisionales.
 */
interface PlanEditorViewProps {
  onContinue: () => void;
}

const DIFFICULTIES: { value: RouteDifficulty; label: string; color: string }[] = [
  { value: 'facil', label: 'Fácil', color: AndeanTheme.colors.primaryDark },
  { value: 'moderado', label: 'Moderado', color: AndeanTheme.colors.amber },
  { value: 'dificil', label: 'Difícil', color: AndeanTheme.colors.difficultyHard },
  { value: 'experto', label: 'Experto', color: AndeanTheme.colors.danger },
];

const WAYPOINT_NUDGE_DEG = 0.0002;

export const PlanEditorView: React.FC<PlanEditorViewProps> = ({ onContinue }) => {
  const plan = usePlanStore((s) => s.plan);
  const {
    saving,
    updatePlan,
    setPoints,
    setPlanMeta,
    undoLastWaypoint,
    clearWaypoints,
    moveWaypoint,
  } = usePlanStore();

  const [title, setTitle] = useState(plan?.title ?? '');
  const [difficulty, setDifficulty] = useState<RouteDifficulty>(plan?.difficulty ?? 'moderado');
  const [start, setStart] = useState<PlannedPoint | null>(plan?.startPoint ?? null);
  const [end, setEnd] = useState<PlannedPoint | null>(plan?.endPoint ?? null);
  const [savedOk, setSavedOk] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editLat, setEditLat] = useState('');
  const [editLng, setEditLng] = useState('');
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waypoints = plan?.waypoints ?? [];

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) {
        clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const handleSave = async () => {
    setLocalError(null);
    setSavedOk(false);
    if (!start || !end) {
      setLocalError('La planificación debe tener punto inicial y destino.');
      return;
    }
    setPlanMeta({ title: title.trim() ? title.trim() : 'Borrador sin título', difficulty });
    const pointsOk = await setPoints(start, end);
    if (!pointsOk) return;
    const ok = await updatePlan();
    if (ok) {
      setSavedOk(true);
      if (savedTimerRef.current) {
        clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = setTimeout(() => {
        setSavedOk(false);
        savedTimerRef.current = null;
      }, 2500);
    }
  };

  const canContinue = start !== null && end !== null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>NOMBRE PROVISIONAL DE LA RUTA</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="Ej. Circo del Valle de la Luna"
          placeholderTextColor={AndeanTheme.colors.fieldHint}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>DIFICULTAD ESTIMADA</Text>
        <View style={styles.chips}>
          {DIFFICULTIES.map((d) => (
            <Pressable
              key={d.value}
              onPress={() => setDifficulty(d.value)}
              style={[styles.chip, difficulty === d.value && styles.chipActive]}
            >
              <Text style={[styles.chipText, difficulty === d.value && { color: d.color }]}>
                {d.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <Text style={styles.sectionTitle}>PUNTOS DE LA RUTA</Text>
      <PlanPointPicker start={start} end={end} onStartChange={setStart} onEndChange={setEnd} height={260} />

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
              <Text style={styles.wpConfirmText}>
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
                  setEditingIndex(null);
                }}
                style={styles.confirmDeleteBtn}
                accessibilityRole="button"
              >
                <Text style={styles.confirmDeleteText}>Confirmar</Text>
              </Pressable>
            </View>
          ) : null}
          {waypoints.map((wp, idx) => (
            <View key={`wp-${idx}`} style={styles.wpBlock}>
              <View style={styles.wpRow}>
                <Pressable
                  onPress={() => {
                    if (editingIndex === idx) {
                      setEditingIndex(null);
                      return;
                    }
                    setEditingIndex(idx);
                    setEditLat(wp.lat.toFixed(6));
                    setEditLng(wp.lng.toFixed(6));
                  }}
                  style={{ flex: 1 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar coordenadas del punto ${idx + 1}`}
                >
                  <Text style={styles.wpCoords}>
                    #{idx + 1} · {wp.lat.toFixed(5)}, {wp.lng.toFixed(5)}
                  </Text>
                </Pressable>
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
              {editingIndex === idx ? (
                <View style={styles.wpEditRow}>
                  <TextInput
                    style={styles.wpEditInput}
                    value={editLat}
                    onChangeText={setEditLat}
                    keyboardType="numeric"
                    placeholder="Lat"
                    placeholderTextColor={AndeanTheme.colors.fieldHint}
                  />
                  <TextInput
                    style={styles.wpEditInput}
                    value={editLng}
                    onChangeText={setEditLng}
                    keyboardType="numeric"
                    placeholder="Lng"
                    placeholderTextColor={AndeanTheme.colors.fieldHint}
                  />
                  <Pressable
                    onPress={() => {
                      const lat = Number(editLat);
                      const lng = Number(editLng);
                      if (
                        !Number.isFinite(lat) ||
                        !Number.isFinite(lng) ||
                        lat < -90 ||
                        lat > 90 ||
                        lng < -180 ||
                        lng > 180
                      ) {
                        setLocalError('Coordenadas inválidas para el punto intermedio.');
                        return;
                      }
                      setLocalError(null);
                      moveWaypoint(idx, { lat, lng });
                      setEditingIndex(null);
                    }}
                    style={styles.wpApplyBtn}
                    accessibilityRole="button"
                  >
                    <Text style={styles.confirmDeleteText}>Mover</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.confirmBadge}>
        <Pin size={14} color={plan?.startPointConfirmed ? AndeanTheme.colors.primaryDark : AndeanTheme.colors.fieldIcon} />
        <Text style={[styles.confirmText, plan?.startPointConfirmed && styles.confirmTextOn]}>
          {plan?.startPointConfirmed
            ? 'Punto inicial real confirmado'
            : 'Punto inicial aún sin confirmar'}
        </Text>
      </View>

      {localError && <Text style={styles.error}>{localError}</Text>}
      {savedOk && (
        <View style={styles.successBanner}>
          <CheckCircle2 size={14} color={AndeanTheme.colors.primaryDark} />
          <Text style={styles.successText}>Cambios guardados correctamente.</Text>
        </View>
      )}

      <Button
        title="GUARDAR CAMBIOS"
        onPress={handleSave}
        loading={saving}
        icon={<Save size={15} color={AndeanTheme.colors.white} />}
      />

      <Button
        title="CONTINUAR: CONFIRMAR PUNTO DE INICIO"
        variant="outline-green"
        onPress={onContinue}
        disabled={!canContinue}
        icon={<ChevronRight size={15} color={AndeanTheme.colors.primaryDark} />}
      />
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
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: AndeanTheme.colors.fieldHint,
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
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: {
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipActive: {
    backgroundColor: AndeanTheme.colors.successBg,
    borderColor: AndeanTheme.colors.successBorder,
  },
  chipText: { fontSize: 11, fontWeight: '700', color: AndeanTheme.colors.inkSecondary },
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
  wpConfirmText: { flex: 1, fontSize: 11, color: AndeanTheme.colors.errorText, fontWeight: '700' },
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
  wpBlock: { gap: 6 },
  wpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  wpCoords: { fontSize: 11, color: AndeanTheme.colors.inkSecondary },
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
  wpEditRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wpEditInput: {
    flex: 1,
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 11,
    color: AndeanTheme.colors.ink,
  },
  wpApplyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: AndeanTheme.colors.cta,
  },
  confirmBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    padding: 10,
  },
  confirmText: { color: AndeanTheme.colors.inkSecondary, fontSize: 11, fontWeight: '700' },
  confirmTextOn: { color: AndeanTheme.colors.ink },
  error: { color: AndeanTheme.colors.errorText, fontSize: 11 },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: AndeanTheme.colors.successBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.successBorder,
    borderRadius: 12,
    padding: 10,
  },
  successText: { color: AndeanTheme.colors.successText, fontSize: 11 },
});