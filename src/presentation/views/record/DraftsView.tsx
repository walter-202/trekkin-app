import React, { useEffect } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { Plus, MapPinned, Route, Clock, ChevronRight } from 'lucide-react-native';
import { useAuth } from '../../../infrastructure/auth/AuthContext';
import {
  hasPendingPlanChanges,
  usePlanStore,
} from '../../../infrastructure/persistence/usePlanStore';
import { AndeanTheme } from '../../theme';
import { Banner, Button } from '../../components/ui';
import { sheetStyles } from '../../components/layout';
import { difficultyLabels, planDistance } from '../../components/plan/planSummary';

/**
 * HU-07 T6 (lista) — Pantalla de borradores del usuario.
 * Muestra los borradores propios y permite crear una planificación nueva.
 * Contenido sobre la hoja blanca del hub RecordView (capas duales).
 */
interface DraftsViewProps {
  onCreate: () => void;
  onOpen: (id: string) => void;
}

export const DraftsView: React.FC<DraftsViewProps> = ({ onCreate, onOpen }) => {
  const { currentUser } = useAuth();
  const { drafts, isLoading, error, listDrafts, plan } = usePlanStore();

  useEffect(() => {
    if (currentUser) listDrafts(currentUser.uid);
  }, [currentUser?.uid]);

  if (!currentUser) return null;

  const owned = drafts.filter((draft) => draft.creatorId === currentUser.uid);
  const recoverable =
    plan?.creatorId === currentUser.uid &&
    (hasPendingPlanChanges(plan) ||
      (error && plan.id && !owned.some((draft) => draft.id === plan.id)));

  const available = owned.filter((draft) => !recoverable || draft.id !== plan?.id);
  const count = available.length + (recoverable ? 1 : 0);
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Mis borradores{count ? ' · ' + count : ''}</Text>
      <Text style={styles.help}>
        Traza tu recorrido en el mapa o importa un archivo GPX, KML o CSV al crear una ruta.
      </Text>
      <Button
        title="Crear nueva ruta"
        onPress={onCreate}
        disabled={isLoading}
        icon={<Plus size={18} color={AndeanTheme.colors.white} />}
      />
      {error && <Banner tone="error" message={error} />}
      {error && !isLoading && (
        <Button
          variant="outline-green"
          title="Reintentar"
          onPress={() => listDrafts(currentUser.uid)}
        />
      )}
      {recoverable && plan ? (
        <Button
          variant="outline-green"
          title={`Retomar borrador local · ${plan.title || 'Sin título'}`}
          onPress={() => onOpen(plan.id)}
        />
      ) : null}

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={AndeanTheme.colors.primaryDark} />
          <Text style={sheetStyles.muted}>Cargando borradores…</Text>
        </View>
      ) : owned.length === 0 ? (
        recoverable || error ? null : (
          <View style={styles.emptyCard}>
            <MapPinned size={36} color={AndeanTheme.colors.successText} />
            <Text style={styles.emptyTitle}>Todavía no tienes borradores</Text>
            <Text style={styles.emptyText}>
              Tus rutas privadas aparecerán aquí para que puedas editarlas o iniciar la grabación
              GPS.
            </Text>
          </View>
        )
      ) : (
        available.map((draft) => (
          <Pressable
            key={draft.id}
            onPress={() => onOpen(draft.id)}
            style={({ pressed }) => [styles.draftCard, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Abrir borrador ${draft.title || 'sin título'}`}
          >
            <View style={styles.draftHeader}>
              <View style={styles.draftIcon}>
                <Route size={16} color={AndeanTheme.colors.fieldIcon} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.draftTitle}>{draft.title || 'Borrador sin título'}</Text>
                <Text style={styles.draftMeta}>
                  {difficultyLabels[draft.difficulty]} ·{' '}
                  {planDistance([draft.startPoint, ...(draft.waypoints ?? []), draft.endPoint])} de
                  trazado
                </Text>
              </View>
              <ChevronRight size={18} color={AndeanTheme.colors.successText} />
            </View>
            <View style={styles.draftFooter}>
              <Clock size={12} color={AndeanTheme.colors.fieldHint} />
              <Text style={styles.draftDate}>
                Actualizado {new Date(draft.updatedAt).toLocaleDateString('es-BO')}
              </Text>
              <Text style={styles.openHint}>
                {plan?.id === draft.id &&
                plan?.status === 'ready_for_gps' &&
                plan.updatedAt >= draft.updatedAt
                  ? 'Lista para GPS'
                  : 'Editar'}
              </Text>
            </View>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    padding: 20,
    paddingBottom: 40,
    gap: 12,
  },
  pageTitle: { fontSize: 22, fontWeight: '800', color: AndeanTheme.colors.ink },
  help: { fontSize: 14, lineHeight: 20, color: AndeanTheme.colors.inkSecondary },
  center: { alignItems: 'center', gap: 8, paddingVertical: 32 },
  emptyCard: {
    backgroundColor: AndeanTheme.colors.successBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.successBorder,
    borderRadius: 16,
    padding: 26,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { color: AndeanTheme.colors.ink, fontSize: 16, fontWeight: '800' },
  emptyText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
  draftCard: {
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 16,
    padding: 14,
  },
  pressed: { opacity: 0.8 },
  draftHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  draftIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: AndeanTheme.colors.successBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftTitle: { color: AndeanTheme.colors.ink, fontSize: 16, fontWeight: '800' },
  draftMeta: { color: AndeanTheme.colors.inkSecondary, fontSize: 13, marginTop: 2 },
  draftFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: AndeanTheme.colors.fieldBorder,
  },
  draftDate: { color: AndeanTheme.colors.fieldHint, fontSize: 12, flex: 1 },
  openHint: { color: AndeanTheme.colors.successText, fontSize: 12, fontWeight: '800' },
});
