import { ResolveDraft } from './ResolveDraft';
import React, { useEffect, useState } from 'react';
import { ActionSurface, FadeSlideIn, ProgressMeter } from '../../components/ui';
import { View, Text, StyleSheet } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { useAuth } from '../../../infrastructure/auth/AuthContext';
import {
  hasPendingPlanChanges,
  usePlanStore,
} from '../../../infrastructure/persistence/usePlanStore';
import { useActivityStore } from '../../../infrastructure/persistence/useActivityStore';
import { RECORDING_WATCH_OPTIONS } from '../../../infrastructure/location/locationService';
import type { FinishActivityResult } from '../../../core/application/activity/FinishActivity.usecase';
import { DraftsView } from './DraftsView';
import { CreateRouteView } from './CreateRouteView';
import { PlanEditorView } from './PlanEditorView';
import { StartPointConfirmView } from './StartPointConfirmView';
import { ReadyForGpsView } from './ReadyForGpsView';
import { TrackingView } from '../activity/TrackingView';
import { ResultView } from '../activity/ResultView';
import { ActivityDetailView } from '../activity/ActivityDetailView';
import { ConfirmActionModal } from '../profile/ConfirmActionModal';
import type { TrekkinActivity } from '../../../core/domain/types';
import { isFreeRecording, isResumableLive, type LiveActivity } from '../../../core/domain/activity';
import { AndeanTheme } from '../../theme';

/**
 * HU-07 + HU-08 — Planificación y grabación GPS.
 * drafts -> create -> editor -> confirm -> ready -> recording -> summary.
 */
type RecordStep =
  'drafts' | 'create' | 'editor' | 'confirm' | 'ready' | 'recording' | 'summary' | 'detail';

interface RecordViewProps {
  onClose?: () => void;
  onRepeatReady: () => void;
  onEditingChange?: (open: boolean) => void;
}

const STEP_TITLES: Record<RecordStep, string> = {
  drafts: 'Mi planificación',
  create: 'Trazar ruta',
  editor: 'Editar ruta',
  confirm: 'Punto de partida',
  ready: 'Ruta preparada',
  recording: 'Grabación de ruta',
  summary: 'Resumen de ruta',
  detail: 'Recorrido',
};

function belongsToPlan(live: LiveActivity | null, planId: string | undefined): boolean {
  return (
    isResumableLive(live) &&
    !isFreeRecording(live) &&
    live?.origin === 'plan' &&
    Boolean(planId) &&
    live?.route.routeId === planId
  );
}

export const RecordView: React.FC<RecordViewProps> = ({ onRepeatReady, onClose, onEditingChange }) => {
  const { currentUser } = useAuth();
  const { plan, initializePlan, newDraftPlan, conflict: draftConflict } = usePlanStore();
  const [step, setStep] = useState<RecordStep>('drafts');
  const [lastSaved, setLastSaved] = useState<TrekkinActivity | null>(null);
  const [starting, setStarting] = useState(false);
  const [replaceWith, setReplaceWith] = useState<string | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  useEffect(() => {
    onEditingChange?.(step !== 'drafts');
    return () => onEditingChange?.(false);
  }, [step, onEditingChange]);

  useEffect(() => {
    let active = true;
    const boot = async () => {
      if (currentUser) {
        await initializePlan(currentUser.uid, currentUser.displayName);
      }
      if (!active) return;
      const currentPlanId = usePlanStore.getState().plan?.id;
      const live = useActivityStore.getState().live;
      if (live?.userId === currentUser?.uid && belongsToPlan(live, currentPlanId)) {
        setStep('recording');
        return;
      }
      const hasActive = await useActivityStore.getState().restoreLiveSession();
      if (!active) return;
      const restored = useActivityStore.getState().live;
      if (
        hasActive &&
        restored?.userId === currentUser?.uid &&
        belongsToPlan(restored, currentPlanId)
      ) {
        setStep('recording');
      }
    };
    void boot();
    return () => {
      active = false;
    };
  }, [currentUser?.uid]);

  if (!currentUser) return null;
  const progress = ['create', 'editor', 'confirm', 'ready'].indexOf(step) + 1;

  const goBack = () => {
    if (usePlanStore.getState().saving || starting) return;
    if (step === 'create' || step === 'editor') {
      setStep('drafts');
      return;
    }
    if (step === 'confirm') {
      setStep('editor');
      return;
    }
    if (step === 'ready') {
      setStep('drafts');
      return;
    }
    if (step === 'detail') {
      setStep('summary');
      return;
    }
    if (step === 'summary') {
      setStep('drafts');
      return;
    }
    if (step === 'recording') {
      setShowExitConfirm(true);
      return;
    }
    if (onClose) onClose();
  };

  const openPlan = async (id?: string, allowReplacement = false) => {
    if (plan?.creatorId === currentUser.uid && hasPendingPlanChanges(plan)) {
      if (id === plan.id) {
        setStep(plan.id && !plan.pendingCreate ? 'editor' : 'create');
        return;
      }
      if (!allowReplacement) {
        setReplaceWith(id ?? '');
        return;
      }
    }
    if (!id) {
      if (await newDraftPlan(currentUser.uid, currentUser.displayName)) setStep('create');
      return;
    }
    if (await usePlanStore.getState().loadDraft(id, currentUser.uid)) {
      const loaded = usePlanStore.getState().plan;
      setStep(
        loaded?.status === 'ready_for_gps' && loaded.startPointConfirmed ? 'ready' : 'editor',
      );
    }
  };

  const handleSaved = () => setStep('editor');

  const handleStartRecording = async () => {
    const currentPlan = usePlanStore.getState().plan;
    if (!currentPlan) return;
    const live = useActivityStore.getState().live;
    if (live?.userId === currentUser.uid && belongsToPlan(live, currentPlan.id)) {
      setStep('recording');
      return;
    }
    if (starting) return;
    setStarting(true);
    const ok = await useActivityStore
      .getState()
      .startFromPlan(currentPlan, currentUser.uid, currentUser.displayName);
    setStarting(false);
    if (ok) setStep('recording');
  };

  const handleFinished = (result: FinishActivityResult) => {
    setLastSaved(result.saved);
    setStep('summary');
  };

  const handleSummaryDone = async () => {
    await usePlanStore.getState().clearPlan();
    await useActivityStore.getState().clearLive();
    setLastSaved(null);
    setStep('drafts');
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <ActionSurface dark
          onPress={goBack}
          style={({ pressed }) => [styles.headerBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <ArrowLeft size={18} color={AndeanTheme.colors.text} />
        </ActionSurface>
        <View style={styles.heading}>
          <Text
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={styles.headerTitle}
          >
            {STEP_TITLES[step]}
          </Text>
          {progress > 0 && (
            <ProgressMeter label="Planificación de ruta" value={progress} steps={4} />
          )}
        </View>
        {progress > 0 && <Text style={styles.progress}>Paso {progress} de 4</Text>}
      </View>

      {/* Hoja blanca: todos los pasos viven sobre la hoja clara (capas duales). */}
      <FadeSlideIn key={step} style={styles.sheet} duration={AndeanTheme.motion.exit} offset={5}>
        {step === 'drafts' && <DraftsView onCreate={() => openPlan()} onOpen={openPlan} />}
        {step === 'create' && <CreateRouteView onSaved={handleSaved} />}
        {step === 'editor' && <PlanEditorView onContinue={() => setStep('confirm')} />}
        {step === 'confirm' && (
          <StartPointConfirmView
            onConfirmed={async () => {
              const ok = await usePlanStore.getState().markReadyForGps();
              if (ok) setStep('ready');
            }}
          />
        )}
        {step === 'ready' && (
          <ReadyForGpsView
            starting={starting}
            onStartRecording={handleStartRecording}
            onDone={() => setStep('drafts')}
            onEdit={() => setStep('editor')}
          />
        )}
        {step === 'recording' && (
          <TrackingView onFinish={handleFinished} watchOptions={RECORDING_WATCH_OPTIONS} />
        )}
        {step === 'summary' && lastSaved && (
          <ResultView
            saved={lastSaved}
            onViewTrack={() => setStep('detail')}
            onClose={handleSummaryDone}
          />
        )}
        {step === 'detail' && lastSaved && (
          <ActivityDetailView onRepeatReady={onRepeatReady} activity={lastSaved} onBack={() => setStep('summary')} />
        )}
      </FadeSlideIn>

      {plan?.creatorId === currentUser.uid && draftConflict && (
        <ResolveDraft done={() => setStep('editor')} />
      )}
      <ConfirmActionModal
        visible={replaceWith !== null}
        title="Cambios sin sincronizar"
        message="Si cambias de ruta, se perderán los cambios del borrador local. Puedes cancelar y retomarlo para guardarlo."
        confirmLabel="Cambiar de ruta"
        tone="danger"
        onConfirm={() => {
          setReplaceWith(null);
          void openPlan(replaceWith || undefined, true);
        }}
        onCancel={() => setReplaceWith(null)}
      />

      <ConfirmActionModal
        visible={showExitConfirm}
        title="Grabación en curso"
        message="La actividad está registrándose. ¿Deseas pausarla y volver al menú?"
        confirmLabel="Pausar y salir"
        tone="primary"
        onConfirm={async () => {
          setShowExitConfirm(false);
          const activity = useActivityStore.getState();
          if (activity.live?.phase === 'paused' || (await activity.pauseActivity()))
            setStep('drafts');
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: AndeanTheme.colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: AndeanTheme.spacing.sm,
    gap: 12,
  },
  headerBtn: {
    width: AndeanTheme.touchTarget,
    height: AndeanTheme.touchTarget,
    borderRadius: AndeanTheme.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AndeanTheme.colors.card,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.border,
  },
  heading: { flex: 1, gap: 6 },
  headerTitle: { color: AndeanTheme.colors.text, fontSize: 18, fontWeight: '800' },
  progress: { fontSize: 13, fontWeight: '600', color: AndeanTheme.colors.primaryLight },
  pressed: { backgroundColor: AndeanTheme.colors.borderLight },
  sheet: {
    overflow: 'hidden',
    flex: 1,
    backgroundColor: AndeanTheme.colors.sheet,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
  },
});
