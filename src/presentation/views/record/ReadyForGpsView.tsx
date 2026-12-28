import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { CheckCircle2, MapPin, Flag, Play, Pencil, Bookmark } from 'lucide-react-native';
import { usePlanStore } from '../../../infrastructure/persistence/usePlanStore';
import { useActivityStore } from '../../../infrastructure/persistence/useActivityStore';
import { Banner, Button } from '../../components/ui';
import { AndeanTheme as T } from '../../theme';
import { coordinateText, difficultyLabels, planDistance } from '../../components/plan/planSummary';

interface ReadyForGpsViewProps {
  onDone: () => void;
  onEdit: () => void;
  starting?: boolean;
  onStartRecording: () => void;
}

export const ReadyForGpsView: React.FC<ReadyForGpsViewProps> = ({
  onDone,
  onEdit,
  starting = false,
  onStartRecording,
}) => {
  const plan = usePlanStore((s) => s.plan);
  const startError = useActivityStore((s) => s.error);
  if (!plan?.startPoint || !plan.endPoint) return null;
  const points = [plan.startPoint, ...plan.waypoints, plan.endPoint];
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heading}>
        <CheckCircle2 size={20} color={T.colors.successText} />
        <Text style={styles.status}>Inicio confirmado</Text>
      </View>
      <Text accessibilityRole="header" style={styles.title}>
        {plan.title}
      </Text>
      <View style={styles.card}>
        <View style={styles.metrics}>
          {[
            [planDistance(points), 'Trazado'],
            [difficultyLabels[plan.difficulty], 'Dificultad'],
            [String(points.length), 'Puntos'],
          ].map(([value, label]) => (
            <View key={label} style={styles.metric}>
              <Text style={styles.metricValue}>{value}</Text>
              <Text style={styles.label}>{label}</Text>
            </View>
          ))}
        </View>
        {(
          [
            ['Inicio', MapPin, plan.startPoint],
            ['Destino', Flag, plan.endPoint],
          ] as const
        ).map(([label, Icon, point]) => (
          <View key={label} style={styles.row}>
            <Icon size={17} color={label === 'Inicio' ? T.colors.cta : T.colors.warningText} />
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.coordinate}>{coordinateText(point)}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.help}>
        Inicia el GPS al llegar al punto de partida. Si sales más tarde, encontrarás la ruta en tus
        borradores.
      </Text>
      {startError && <Banner tone="error" message={startError} />}
      <Button
        title="Iniciar ruta con GPS"
        loading={starting}
        onPress={onStartRecording}
        icon={<Play size={16} color={T.colors.white} fill={T.colors.white} />}
      />
      <Button
        title="Guardar y salir"
        variant="outline-green"
        disabled={starting}
        onPress={onDone}
        icon={<Bookmark size={16} color={T.colors.cta} />}
      />
      <Button
        title="Editar planificación"
        variant="outline-muted"
        disabled={starting}
        onPress={onEdit}
        icon={<Pencil size={16} color={T.colors.inkSecondary} />}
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
    maxWidth: 620,
    alignSelf: 'center',
  },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { fontSize: 14, color: T.colors.successText, fontWeight: '700' },
  title: { fontSize: T.typography.sizes.xl, color: T.colors.ink, fontWeight: '800' },
  card: {
    borderRadius: T.borderRadius.lg,
    borderWidth: 1,
    borderColor: T.colors.fieldBorder,
    overflow: 'hidden',
    paddingBottom: 12,
    gap: 12,
  },
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: T.colors.successBg,
    paddingVertical: 14,
    gap: 6,
  },
  metric: { flexGrow: 1, alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  metricValue: { color: T.colors.cta, fontWeight: '800', fontSize: 16 },
  label: { color: T.colors.inkSecondary, fontSize: 13 },
  coordinate: {
    color: T.colors.ink,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    marginLeft: 'auto',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    gap: 8,
  },
  help: { fontSize: 14, lineHeight: 20, color: T.colors.inkSecondary },
});
