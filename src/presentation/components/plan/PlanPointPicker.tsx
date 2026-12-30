import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { MapPin, Flag, Route, Check } from 'lucide-react-native';
import { planDistance, coordinateText } from './planSummary';
import { ActionSurface } from '../ui';
import { RouteMap, type MapStatus } from '../map/RouteMap';
import { MapThemeSelector } from '../map/MapThemeSelector';
import { DEFAULT_MAP_THEME, type OnlineMapTheme } from '../../../infrastructure/map/mapStyle';
import type { PlannedPoint } from '../../../core/domain/plan';
import { AndeanTheme as T } from '../../theme';

interface PlanPointPickerProps {
  start: PlannedPoint | null;
  end: PlannedPoint | null;
  waypoints: PlannedPoint[];
  activeIndex: number;
  editing: boolean;
  onMoveWaypoint: (index: number, point: PlannedPoint) => void;
  onStartChange: (point: PlannedPoint) => void;
  onEndChange: (point: PlannedPoint) => void;
  onAddWaypoint: (point: PlannedPoint) => void;
}

const tabs = [
  { id: 'start', title: 'Inicio', icon: MapPin, hint: 'Toca el mapa para fijar el inicio.' },
  { id: 'end', title: 'Destino', icon: Flag, hint: 'Toca el mapa para fijar el destino.' },
  {
    id: 'via',
    title: 'Puntos',
    icon: Route,
    hint: 'Toca para añadir puntos intermedios en orden.',
  },
] as const;

export const PlanPointPicker = ({
  start,
  end,
  waypoints,
  activeIndex,
  editing,
  onMoveWaypoint,
  onStartChange,
  onEndChange,
  onAddWaypoint,
}: PlanPointPickerProps) => {
  const [tab, setTab] = useState<(typeof tabs)[number]>(
    !start ? tabs[0] : !end ? tabs[1] : tabs[2],
  );
  const [status, setStatus] = useState<MapStatus>('loading');
  const [mapTheme, setMapTheme] = useState<OnlineMapTheme>(DEFAULT_MAP_THEME);
  const { height } = useWindowDimensions();
  const trail = useMemo(
    () => [start, ...waypoints, end].filter((pt): pt is PlannedPoint => !!pt),
    [start, waypoints, end],
  );
  const selected = tab.id === 'via' && !editing ? waypoints[activeIndex] : undefined;
  const selectPoint = (point: PlannedPoint) => {
    if (editing) return;
    if (tab.id === 'start') {
      onStartChange({ ...point, name: 'Inicio provisional' });
      setTab(end ? tabs[2] : tabs[1]);
    } else if (tab.id === 'end') {
      onEndChange({ ...point, name: 'Destino provisional' });
      setTab(start ? tabs[2] : tabs[0]);
    } else onAddWaypoint(point);
  };
  return (
    <View style={styles.picker}>
      <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel="Punto que se va a marcar">
        {tabs.map((item) => {
          const active = tab.id === item.id;
          const placed = item.id === 'start' ? !!start : item.id === 'end' ? !!end : false;
          const Icon = placed ? Check : item.icon;
          return (
            <ActionSurface
              key={item.id}
              onPress={() => setTab(item)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.title}
              style={({ pressed }) => [
                styles.tab,
                active && styles.active,
                pressed && styles.pressed,
              ]}
            >
              <Icon size={14} color={active ? T.colors.white : T.colors.inkSecondary} />
              <Text style={[styles.label, active && styles.selected]}>{item.title}</Text>
            </ActionSurface>
          );
        })}
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.hint}>
        {status === 'trace'
          ? 'Para marcar puntos, reintenta cargar el mapa.'
          : editing
            ? 'Aplica las coordenadas o cancela para volver al mapa.'
            : selected
              ? `Arrastra el punto ${activeIndex + 1} o toca el mapa para añadir otro.`
              : tab.hint}
      </Text>
      <View style={styles.mapBlock}>
        <RouteMap
          onStatus={setStatus}
          start={start}
          end={end}
          fitTo={trail}
          trail={trail}
          followUser={false}
          mapTheme={mapTheme}
          onPressCoordinate={selectPoint}
          editableWaypoint={selected ? { index: activeIndex, lat: selected.lat, lng: selected.lng } : undefined}
          onMoveWaypoint={onMoveWaypoint}
          height={Math.max(200, Math.min(300, Math.round(height * 0.29)))}
          accessibilityLabel="Mapa para elegir inicio y destino"
        >
          <MapThemeSelector value={mapTheme} onChange={setMapTheme} offlinePackActive={false} />
        </RouteMap>
      </View>
      <View style={styles.statusCard}>
        {start && end && (
          <View style={styles.statusRow} accessibilityLiveRegion="polite">
            <Text style={styles.distance}>{planDistance(trail)} de trazado</Text>
            <Text style={styles.distance}>{trail.length} puntos</Text>
          </View>
        )}
        {[start, end].map((point, i) => (
          <View style={styles.statusRow} key={tabs[i].id}>
            <Text style={styles.label}>{tabs[i].title}</Text>
            <Text style={styles.hint}>{point ? coordinateText(point) : 'Sin marcar'}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  picker: { gap: T.spacing.sm },
  mapBlock: { borderRadius: T.borderRadius.lg, overflow: 'hidden' },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: T.spacing.xs },
  tab: {
    flex: 1,
    minWidth: 82,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: T.spacing.xs,
    minHeight: T.touchTarget,
    paddingHorizontal: T.spacing.xs,
    backgroundColor: T.colors.field,
    borderWidth: 1,
    borderColor: T.colors.fieldBorder,
    borderRadius: T.borderRadius.md,
  },
  active: { backgroundColor: T.colors.cta, borderColor: T.colors.cta },
  pressed: { opacity: 0.78 },
  selected: { color: T.colors.white },
  label: { fontSize: T.typography.sizes.sm, fontWeight: '700', color: T.colors.ink },
  hint: {
    fontSize: T.typography.sizes.sm,
    color: T.colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  distance: { color: T.colors.successText, fontSize: 14, fontWeight: '700' },
  statusCard: {
    backgroundColor: T.colors.field,
    borderRadius: T.borderRadius.md,
    padding: T.spacing.md,
    gap: T.spacing.sm,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: T.spacing.xs,
  },
});
