import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check, ChevronDown, ChevronUp } from 'lucide-react-native';
import type { RoutePlan } from '../../../core/domain/plan';
import { TERRAIN_TYPES, WEATHER_TYPES } from '../../../core/domain/types';
import { ActionSurface, Field } from '../ui';
import { AndeanTheme as T } from '../../theme';

type Details = Pick<RoutePlan, 'terrainType' | 'weather' | 'description'>;
interface Props {
  plan: Details;
  disabled: boolean;
  onChange: (edits: Partial<Details>) => void;
}

function Choice<Value extends string>({ title, options, selected, choose, disabled }: {
  title: string;
  options: readonly Value[];
  selected?: Value | null;
  choose: (value: Value | null) => void;
  disabled: boolean;
}) {
  return (
    <>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.options}>
        {options.map(value => {
          const checked = value === selected;
          const label = value[0].toUpperCase() + value.slice(1);
          return (
            <ActionSurface
              key={value}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={title + ' · ' + label}
              accessibilityState={{ selected: checked }}
              style={({ pressed }) => [styles.chip, checked && styles.chosen, pressed && styles.pressed]}
              onPress={() => choose(checked ? null : value)}
            >
              {checked && <Check size={15} color={T.colors.cta} />}
              <Text style={styles.option}>{label}</Text>
            </ActionSurface>
          );
        })}
      </View>
    </>
  );
}

export function PlanDetails({ plan, disabled, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const Icon = open ? ChevronUp : ChevronDown;
  const summary = [plan.terrainType, plan.weather, plan.description?.trim() && 'con notas'].filter(Boolean);
  return (
    <View style={styles.container}>
      <ActionSurface
        accessibilityLabel="Terreno, clima y notas"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <View style={styles.copy}>
          <Text style={styles.label}>Terreno, clima y notas</Text>
          <Text style={styles.hint}>{summary.join(' · ') || 'Opcional'}</Text>
        </View>
        <Icon size={18} color={T.colors.cta} />
      </ActionSurface>
      {open && (
        <View style={styles.body}>
          <Choice title="Terreno" options={TERRAIN_TYPES} selected={plan.terrainType}
            disabled={disabled} choose={terrainType => onChange({ terrainType })} />
          <Choice title="Clima previsto" options={WEATHER_TYPES} selected={plan.weather}
            disabled={disabled} choose={weather => onChange({ weather })} />
          <Text style={styles.hint}>El clima es una estimación tuya. Las notas formarán parte de la descripción de la ruta.</Text>
          <Field label="Notas del recorrido" value={plan.description ?? ''} editable={!disabled}
            multiline maxLength={5000} onChangeText={description => onChange({ description })}
            placeholder="Ej. Cruce de río antes del mirador" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderColor: T.colors.fieldBorder, borderWidth: 1, borderRadius: T.borderRadius.lg },
  header: { flexDirection: 'row', alignItems: 'center', padding: T.spacing.md, minHeight: T.touchTarget },
  body: { gap: T.spacing.sm, paddingHorizontal: T.spacing.md },
  copy: { flex: 1, gap: T.spacing.xs },
  label: { fontSize: T.typography.sizes.sm, color: T.colors.ink, fontWeight: '700' },
  hint: { color: T.colors.inkSecondary, fontSize: T.typography.sizes.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: T.spacing.xs, marginBottom: T.spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: T.spacing.xs,
    minHeight: T.touchTarget, paddingHorizontal: T.spacing.sm, flexGrow: 1,
    borderRadius: T.borderRadius.md, borderWidth: 1, borderColor: T.colors.fieldBorder },
  option: { color: T.colors.ink, fontSize: T.typography.sizes.sm, fontWeight: '600' },
  chosen: { borderColor: T.colors.cta, backgroundColor: T.colors.successBg },
  pressed: { opacity: 0.7 },
});
