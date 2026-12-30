import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { CoordinatesSchema } from '../../../core/domain/activity.schemas';
import { usePlanStore } from '../../../infrastructure/persistence/usePlanStore';
import { AndeanTheme as T } from '../../theme';
import { ActionSurface, Button, Field } from '../ui';
import {
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
  X,
} from 'lucide-react-native';
import { coordinateText } from './planSummary';

const STEP = 0.0002;
const DIRECTIONS = [
  ['N', STEP, 0, ArrowUp],
  ['S', -STEP, 0, ArrowDown],
  ['E', 0, STEP, ArrowRight],
  ['O', 0, -STEP, ArrowLeft],
] as const;

/** Un punto editable por vez, incluso para trazados largos. */
export const WaypointEditor = ({
  index,
  onSelect,
  onEditingChange,
}: {
  index: number;
  onSelect: (next: number | null) => void;
  onEditingChange: (editing: boolean) => void;
}) => {
  const { plan, waypointHistory, undoWaypointEdit, removeWaypoint, clearWaypoints, moveWaypoint } = usePlanStore();
  const canUndo = waypointHistory.length > 0;
  const points = plan?.waypoints ?? [];
  const point = points[index];
  const [clearTarget, setClearTarget] = useState<typeof points | null>(null);
  const confirm = clearTarget === points;
  const [coords, setCoords] = useState<{ lat: string; lng: string } | null>(null);
  const [error, setError] = useState<{ lat?: string; lng?: string } | null>(null);
  const editing = coords !== null;
  useEffect(() => {
    onEditingChange(editing);
    return () => onEditingChange(false);
  }, [editing, onEditingChange]);
  const select = (next: number | null) => {
    onSelect(next);
    setCoords(null);
    setClearTarget(null);
    setError(null);
  };
  const undo = (
    <Button
      variant="outline-muted"
      title="Deshacer"
      accessibilityLabel="Deshacer cambio de puntos"
      disabled={!canUndo}
      onPress={() => {
        undoWaypointEdit();
        select(index < 0 ? null : index);
      }}
    />
  );
  if (!point) return canUndo ? <View style={styles.card}>{undo}</View> : null;
  const move = (lat: number, lng: number) => {
    const result = CoordinatesSchema.safeParse({ lat, lng });
    if (!result.success) {
      const invalid = result.error.flatten().fieldErrors;
      setError({
        lat: invalid.lat ? 'Escribe una latitud entre −90 y 90.' : undefined,
        lng: invalid.lng ? 'Escribe una longitud entre −180 y 180.' : undefined,
      });
      return;
    }
    moveWaypoint(index, result.data);
    select(index);
  };
  const parse = (value: string) => (value.trim() ? Number(value.replace(',', '.')) : NaN);
  return (
    <View style={styles.card}>
      <View style={styles.pager}>
        {points.length > 1 && (
          <ActionSurface
            accessibilityRole="button"
            accessibilityLabel="Anterior"
            disabled={index === 0}
            accessibilityState={{ disabled: index === 0 }}
            style={({ pressed }) => [styles.control, pressed && styles.pressed]}
            onPress={() => select(index - 1)}
          >
            <ChevronLeft
              size={18}
              color={index === 0 ? T.colors.fieldBorderStrong : T.colors.cta}
            />
          </ActionSurface>
        )}
        <Text style={styles.title} accessibilityLiveRegion="polite">
          Punto intermedio {index + 1} de {points.length}
        </Text>
        {points.length > 1 && (
          <ActionSurface
            accessibilityRole="button"
            accessibilityLabel="Siguiente"
            disabled={index === points.length - 1}
            accessibilityState={{ disabled: index === points.length - 1 }}
            style={({ pressed }) => [styles.control, pressed && styles.pressed]}
            onPress={() => select(index + 1)}
          >
            <ChevronRight
              size={18}
              color={index === points.length - 1 ? T.colors.fieldBorderStrong : T.colors.cta}
            />
          </ActionSurface>
        )}
      </View>
      <View style={styles.pager}>
        <ActionSurface
          style={({ pressed }) => [styles.control, styles.direction, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={editing ? 'Cancelar edición' : `Editar coordenadas del punto ${index + 1}`}
          accessibilityState={{ expanded: !!coords }}
          onPress={() => {
            setError(null);
            setClearTarget(null);
            setCoords(coords ? null : { lat: point.lat.toFixed(6), lng: point.lng.toFixed(6) });
          }}
        >
          {coords ? <X color={T.colors.cta} size={16} /> : <Pencil color={T.colors.cta} size={16} />}
          <Text style={[styles.text, styles.coordinates]} accessibilityLiveRegion="polite">
            {coords ? 'Cancelar edición' : coordinateText(point)}
          </Text>
        </ActionSurface>
        {!editing && !confirm && (
          <ActionSurface
            accessibilityLabel={`Quitar punto intermedio ${index + 1}`}
            accessibilityRole="button"
            style={({ pressed }) => [styles.control, pressed && styles.pressed]}
            onPress={() => {
              removeWaypoint(index);
              select(index === points.length - 1 ? null : index);
            }}
          >
            <Trash2 size={18} color={T.colors.errorText} />
          </ActionSurface>
        )}
      </View>
      {coords ? (
        <>
          {(['lat', 'lng'] as const).map((axis) => (
            <Field
              key={axis}
              label={axis === 'lat' ? 'Latitud' : 'Longitud'}
              value={coords[axis]}
              error={error?.[axis]}
              keyboardType="numbers-and-punctuation"
              accessibilityLabel={axis === 'lat' ? 'Latitud' : 'Longitud'}
              onChangeText={(value) => {
                setError((prev) => prev && { ...prev, [axis]: undefined });
                setCoords({ ...coords, [axis]: value });
              }}
            />
          ))}
          <Button title="Mover" onPress={() => move(parse(coords.lat), parse(coords.lng))} />
        </>
      ) : (
        <View style={styles.row}>
          {DIRECTIONS.map(([dir, dLat, dLng, Icon]) => (
            <ActionSurface
              key={dir}
              accessibilityLabel={`Mover punto ${index + 1} al ${dir}`}
              accessibilityRole="button"
              style={({ pressed }) => [styles.control, styles.direction, pressed && styles.pressed]}
              onPress={() =>
                move(Number((point.lat + dLat).toFixed(6)), Number((point.lng + dLng).toFixed(6)))
              }
            >
              <Icon size={15} color={T.colors.cta} />
              <Text style={styles.text}>{dir}</Text>
            </ActionSurface>
          ))}
        </View>
      )}
      {!editing && error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error.lat ?? error.lng}
        </Text>
      )}
      {!editing && confirm && (
        <Text accessibilityRole="alert" style={styles.error}>
          ¿Eliminar todos los puntos intermedios?
        </Text>
      )}
      {!editing && (
        <View style={styles.row}>
          {confirm ? (
            <>
              <Button variant="outline-muted" title="Cancelar" onPress={() => setClearTarget(null)} />
              <Button
                variant="outline-danger"
                title="Confirmar"
                onPress={() => {
                  clearWaypoints();
                  select(null);
                }}
              />
            </>
          ) : (
            <>
              {undo}
              <Button
                variant="outline-danger"
                accessibilityLabel="Limpiar puntos intermedios"
                title="Limpiar"
                onPress={() => setClearTarget(points)}
              />
            </>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginTop: T.spacing.md,
    padding: T.spacing.md,
    gap: T.spacing.sm,
    backgroundColor: T.colors.field,
    borderRadius: T.borderRadius.lg,
  },
  pager: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: T.spacing.sm },
  title: {
    flex: 1,
    textAlign: 'center',
    color: T.colors.ink,
    fontWeight: '800',
    fontSize: T.typography.sizes.md,
  },
  text: { color: T.colors.cta, fontWeight: '700', fontSize: T.typography.sizes.sm },
  error: { color: T.colors.errorText, fontSize: T.typography.sizes.sm },
  control: {
    minHeight: T.touchTarget,
    minWidth: T.touchTarget,
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: T.borderRadius.sm,
    backgroundColor: T.colors.sheet,
  },
  direction: { flex: 1, minWidth: T.touchTarget },
  coordinates: { flexShrink: 1, textAlign: 'center' },
  pressed: { backgroundColor: T.colors.successBorder },
});
