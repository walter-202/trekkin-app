import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, useWindowDimensions, Pressable } from 'react-native';
import { Navigation, CheckCircle2, MapPin, Undo2 } from 'lucide-react-native';
import { RouteMap, type MapStatus } from '../../components/map/RouteMap';
import { MapThemeSelector } from '../../components/map/MapThemeSelector';
import { DEFAULT_MAP_THEME, type OnlineMapTheme } from '../../../infrastructure/map/mapStyle';
import { locationService } from '../../../infrastructure/location/locationService';
import { Banner, Button } from '../../components/ui';
import { usePlanStore } from '../../../infrastructure/persistence/usePlanStore';
import type { PlannedPoint } from '../../../core/domain/plan';
import { coordinateText } from '../../components/plan/planSummary';
import { AndeanTheme as T } from '../../theme';

interface StartPointConfirmViewProps {
  onConfirmed: () => void;
}

export const StartPointConfirmView: React.FC<StartPointConfirmViewProps> = ({ onConfirmed }) => {
  const { plan, saving, confirmStart, error } = usePlanStore();
  const [selection, setSelection] = useState<{ point: PlannedPoint; source: 'map' | 'gps' } | null>(
    null,
  );
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [status, setStatus] = useState<MapStatus>('loading');
  const [mapTheme, setMapTheme] = useState<OnlineMapTheme>(DEFAULT_MAP_THEME);
  const { height } = useWindowDimensions();
  const request = useRef(0);
  const target = selection?.point ?? plan?.startPoint;
  const usingGps = selection?.source === 'gps';
  const reset = () => {
    request.current++;
    setLocating(false);
    setSelection(null);
    setLocationError(null);
  };
  // Una corrección manual debe ganar a cualquier lectura de GPS pendiente.
  const locate = async () => {
    const id = ++request.current;
    setLocating(true);
    setLocationError(null);
    try {
      const pos = await locationService.getCurrentPosition();
      if (id !== request.current) return;
      if (!pos) throw new Error();
      setSelection({
        source: 'gps',
        point: { lat: pos.latitude, lng: pos.longitude, name: 'Ubicación actual' },
      });
    } catch {
      if (id === request.current)
        setLocationError(
          'No se pudo obtener tu ubicación. Revisa los permisos o marca el inicio en el mapa.',
        );
    } finally {
      if (id === request.current) setLocating(false);
    }
  };
  const handleConfirm = async () => {
    if (!target || saving || locating) return;
    if (await confirmStart(target)) onConfirmed();
  };
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.title}>{plan?.title}</Text>
      <Text style={styles.help}>
        {status === 'trace'
          ? 'Conserva el inicio previsto o usa tu ubicación actual. Para mover el punto, recarga el mapa.'
          : 'Conserva el inicio previsto, toca el mapa para moverlo o usa el GPS si ya estás allí.'}
      </Text>
      <View style={styles.mapBlock}>
        <RouteMap
          onStatus={setStatus}
          start={target}
          fitTo={target ? [target] : []}
          followUser={selection?.source !== 'map'}
          mapTheme={mapTheme}
          onPressCoordinate={(c) => {
            if (saving) return;
            reset();
            setSelection({
              source: 'map',
              point: { lat: c.lat, lng: c.lng, name: 'Inicio confirmado' },
            });
          }}
          height={Math.max(210, Math.min(Math.round(height * 0.35), 320))}
          accessibilityLabel="Mapa para confirmar punto de inicio"
        >
          <MapThemeSelector value={mapTheme} onChange={setMapTheme} offlinePackActive={false} />
        </RouteMap>
      </View>
      <View style={styles.infoCard}>
        <MapPin size={20} color={T.colors.successText} />
        <View style={styles.info} accessibilityLiveRegion="polite">
          <Text style={styles.infoLabel}>
            {usingGps
              ? 'Ubicación actual'
              : selection
                ? 'Inicio elegido en el mapa'
                : 'Inicio previsto'}
          </Text>
          <Text style={styles.infoValue}>
            {target ? coordinateText(target) : 'Elige un punto en el mapa'}
          </Text>
        </View>
        {selection && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Restablecer inicio previsto"
            disabled={saving}
            onPress={reset}
            style={({ pressed }) => [styles.undo, pressed && styles.pressed]}
          >
            <Undo2 size={16} color={T.colors.cta} />
            <Text style={styles.undoText}>Deshacer</Text>
          </Pressable>
        )}
      </View>
      {locationError && <Banner tone="error" message={locationError} />}
      <Button
        title={usingGps ? 'Actualizar ubicación' : 'Usar mi ubicación actual'}
        accessibilityLabel="USAR MI UBICACIÓN ACTUAL"
        variant="outline-green"
        onPress={locate}
        loading={locating}
        disabled={saving}
        icon={<Navigation size={16} color={T.colors.successText} />}
      />
      {error && <Banner tone="error" message={error} />}
      <Button
        title="Confirmar punto de inicio"
        accessibilityLabel="CONFIRMAR PUNTO DE INICIO"
        onPress={handleConfirm}
        loading={saving}
        disabled={!target || locating}
        icon={<CheckCircle2 size={17} color={T.colors.white} />}
      />
    </ScrollView>
  );
};
const styles = StyleSheet.create({
  content: {
    padding: T.spacing.lg,
    paddingTop: T.spacing.xl,
    paddingBottom: T.spacing.xxl,
    gap: T.spacing.md,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  title: { color: T.colors.ink, fontWeight: '800', fontSize: T.typography.sizes.lg },
  help: { color: T.colors.inkSecondary, fontSize: 14, lineHeight: 20 },
  mapBlock: { borderRadius: T.borderRadius.lg, overflow: 'hidden' },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: T.colors.successBg,
    borderRadius: T.borderRadius.md,
    padding: 10,
  },
  info: { flexGrow: 1, gap: 3 },
  infoLabel: { color: T.colors.cta, fontSize: 14, fontWeight: '700' },
  infoValue: { color: T.colors.ink, fontSize: 13, fontVariant: ['tabular-nums'] },
  undo: {
    minHeight: T.touchTarget,
    padding: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
  },
  pressed: { backgroundColor: T.colors.successBorder },
  undoText: { fontWeight: '700', color: T.colors.cta, fontSize: 13 },
});
