import { calculateTrackDistanceKm } from '../../../core/domain/calculations';
import { TrailProfile } from '../../components/field/TrailProfile';
import React, { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, useWindowDimensions } from 'react-native';
import { Save, ChevronRight, Check } from 'lucide-react-native';
import { SaveDraftSchema, ROUTE_DIFFICULTY_VALUES } from '../../../core/domain/plan.schemas';
import { MAX_WAYPOINTS, usePlanStore } from '../../../infrastructure/persistence/usePlanStore';
import { PlanPointPicker } from '../../components/plan/PlanPointPicker';
import { WaypointEditor } from '../../components/plan/WaypointEditor';
import { ActionSurface, Banner, Button, Field, useReducedMotion } from '../../components/ui';
import { sheetStyles } from '../../components/layout';
import { AndeanTheme as T } from '../../theme';
import { difficultyLabels } from '../../components/plan/planSummary';
import { PlanDetails } from '../../components/plan/PlanDetails';
import { PlanImport } from '../../components/plan/PlanImport';

interface PlanFormProps {
  mode: 'create' | 'edit';
  onNext: () => void;
}

/** Creación y edición usan el mismo borrador local y la misma validación. */
export const PlanForm = ({ mode, onNext }: PlanFormProps) => {
  const { plan, setPlanMeta, saveDraft, updatePlan, saving, error, addWaypoint, moveWaypoint } = usePlanStore();
  const reduced = useReducedMotion();
  const creating = mode === 'create';
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 380;
  const [selection, setSelection] = useState<number | null>(null);
  const [editingPoint, setEditingPoint] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [imported, setImported] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const track = useMemo(() => {
    if (!plan?.startPoint || !plan.endPoint) return null;
    const points = [plan.startPoint, ...plan.waypoints, plan.endPoint];
    return points.some(p => p.altitude != null) ? points : null;
  }, [plan?.startPoint, plan?.endPoint, plan?.waypoints]);
  if (!plan) return null;
  const lastIndex = plan.waypoints.length - 1;
  const activeIndex = Math.min(selection ?? lastIndex, lastIndex);

  function guidance() {
    if (editingPoint) return 'Aplica las coordenadas o cancela la edición para guardar.';
    if (saving) return 'Guardando…';
    if (!plan?.startPoint && !plan?.endPoint) return 'Marca el inicio y el destino para guardar.';
    if (!plan?.startPoint) return 'Falta marcar el inicio de la ruta.';
    if (!plan.endPoint) return 'Falta marcar el destino de la ruta.';
    return plan.hasEdits ? 'Cambios locales · Guarda para sincronizar' : 'Borrador sincronizado';
  }

  const save = async (advance: boolean) => {
    if (saving || editingPoint) return;
    setAdvancing(advance);
    const parsed = SaveDraftSchema.safeParse({
      ...plan,
      title: plan.title,
      difficulty: plan.difficulty,
      start: plan.startPoint,
      end: plan.endPoint,
    });
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? 'Revisa el nombre y los puntos de la ruta.');
      scroll.current?.scrollTo({ y: 0, animated: !reduced });
      return;
    }
    setMessage(null);
    if (parsed.data.title !== plan.title) setPlanMeta({ title: parsed.data.title });
    if (!(await (creating ? saveDraft() : updatePlan()))) return;
    if (advance) onNext();
    else setSavedAt(usePlanStore.getState().plan?.updatedAt ?? null);
  };

  return (
    <ScrollView
      ref={scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View pointerEvents={saving ? 'none' : 'auto'}>
        <Field
          label="Nombre provisional de la ruta"
          editable={!saving}
          value={plan.title}
          onChangeText={(title) => {
            setMessage(null);
            setPlanMeta({ title });
          }}
          placeholder="Ej. Mirador del Valle de la Luna"
          returnKeyType="done"
          error={message}
        />
        {!creating && (
          <View style={styles.options}>
            <Text style={sheetStyles.fieldLabel}>Dificultad estimada</Text>
            <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Dificultad estimada">
              {ROUTE_DIFFICULTY_VALUES.map((value) => {
                const active = plan.difficulty === value;
                return (
                  <ActionSurface
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                    onPress={() => { if (!active) setPlanMeta({ difficulty: value }); }}
                    style={({ pressed }) => [
                      styles.chip,
                      compact && styles.compactChip,
                      active && styles.active,
                      pressed && styles.pressed,
                    ]}
                  >
                    {active && <Check size={14} color={T.colors.cta} />}
                    <Text style={[styles.chipText, active && styles.selected]}>
                      {difficultyLabels[value]}
                    </Text>
                  </ActionSurface>
                );
              })}
            </View>
          </View>
        )}
        <PlanPointPicker
          key={imported ? 'imported' : 'manual'}
          start={plan.startPoint}
          end={plan.endPoint}
          waypoints={plan.waypoints}
          onStartChange={(startPoint) => setPlanMeta({ startPoint })}
          onEndChange={(endPoint) => setPlanMeta({ endPoint })}
          activeIndex={activeIndex}
          editing={editingPoint}
          onMoveWaypoint={moveWaypoint}
          onAddWaypoint={(point) => {
            if (plan.waypoints.length >= MAX_WAYPOINTS) return;
            addWaypoint(point);
            setSelection(null);
          }}
        />
        {plan.waypoints.length >= MAX_WAYPOINTS && (
          <Banner
            tone="error"
            message="Límite de 5000 puntos intermedios alcanzado. Elimina un punto para añadir otro."
          />
        )}
        {track && <TrailProfile points={track} distance={calculateTrackDistanceKm(track)} minutes={0} />}
        <WaypointEditor
          index={activeIndex}
          onSelect={setSelection}
          onEditingChange={setEditingPoint}
        />
      </View>
      {creating && !plan.startPoint && !plan.endPoint && !plan.waypoints.length && (
        <PlanImport
          onImported={() => {
            setImported(true);
            setMessage(null);
            scroll.current?.scrollTo({ y: 0, animated: !reduced });
          }}
        />
      )}
      <PlanDetails key={plan.id} plan={plan} disabled={saving} onChange={setPlanMeta} />
      {error && <Banner tone="error" message={error} />}
      {!error && savedAt === plan.updatedAt && (
        <Banner tone="success" message="Cambios guardados." />
      )}
      {!creating && (
        <Button
          title="Guardar y confirmar inicio"
          accessibilityLabel="CONTINUAR: CONFIRMAR PUNTO DE INICIO"
          onPress={() => save(true)}
          loading={saving && advancing}
          disabled={saving || editingPoint || !plan.startPoint || !plan.endPoint}
          icon={<ChevronRight size={17} color={T.colors.white} />}
        />
      )}
      <Button
        variant={creating ? 'primary' : 'outline-muted'}
        title={creating ? 'Guardar borrador' : 'Guardar cambios'}
        accessibilityLabel={creating ? 'GUARDAR BORRADOR' : 'GUARDAR CAMBIOS'}
        onPress={() => save(creating)}
        loading={saving && (creating || !advancing)}
        disabled={saving || editingPoint || !plan.startPoint || !plan.endPoint}
        icon={<Save size={16} color={creating ? T.colors.white : T.colors.inkSecondary} />}
      />
      {!error && (
        <Text accessibilityLiveRegion="polite" style={styles.status}>
          {guidance()}
        </Text>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {
    padding: T.spacing.lg,
    paddingBottom: T.spacing.xxl,
    gap: T.spacing.md,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  status: { textAlign: 'center', fontSize: 13, color: T.colors.fieldHint },
  options: { gap: T.spacing.sm, marginBottom: T.spacing.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: T.spacing.xs },
  chip: {
    minHeight: T.touchTarget,
    flexGrow: 1,
    flexBasis: 78,
    borderRadius: T.borderRadius.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: T.spacing.xs,
    paddingHorizontal: T.spacing.xs,
    borderWidth: 1,
    borderColor: T.colors.fieldBorder,
  },
  compactChip: { flexBasis: '46%' },
  chipText: { fontSize: T.typography.sizes.sm, color: T.colors.inkSecondary, fontWeight: '600' },
  active: { backgroundColor: T.colors.successBg, borderColor: T.colors.successText },
  selected: { color: T.colors.cta, fontWeight: '800' },
  pressed: { backgroundColor: T.colors.successBorder },
});
