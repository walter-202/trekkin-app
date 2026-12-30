import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Platform,
} from "react-native";
import { Crosshair, AlertTriangle } from "lucide-react-native";
import * as Location from "expo-location";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import {
  locationService,
  RECORDING_WATCH_OPTIONS,
} from "../../../infrastructure/location/locationService";
import {
  seedQualityCheck,
  type FreeRecordingPosition,
} from "../../../core/application/activity/StartFreeRecording.usecase";
import type { FinishActivityResult } from "../../../core/application/activity/FinishActivity.usecase";
import type { TrekkinActivity } from "../../../core/domain/types";
import { TrackingView } from "../activity/TrackingView";
import { ForegroundLocationSettings } from "../activity/ForegroundLocationSettings";
import { ResultView } from "../activity/ResultView";
import { HistoryView } from "../activity/HistoryView";
import { ActivityDetailView } from "../activity/ActivityDetailView";
import { freeRecordingBootAction } from "./freeRecordingBoot";
import { AndeanTheme } from "../../theme";
import { ActivityShell } from "../activity/ActivityShell";

/**
 * HU-08 — Grabación libre: GRABAR RUTA sin plan, borrador ni destino.
 * locating → tracking → result → history / detail.
 * El punto inicial proviene del GPS actual del teléfono. Reutiliza
 * TrackingView / ResultView / HistoryView / store (autosave offline) sin tocar HU-06/07.
 */
type FreeStep = "locating" | "tracking" | "result" | "history" | "detail";

const TITLES: Record<FreeStep, string> = {
  locating: "Grabación libre",
  tracking: "Grabación libre",
  result: "Resumen de ruta",
  history: "Mis actividades",
  detail: "Detalle del recorrido",
};

interface FreeRecordViewProps {
  onClose?: () => void;
  onRepeatReady: () => void;
}

export const FreeRecordView: React.FC<FreeRecordViewProps> = ({ onRepeatReady, onClose }) => {
  const { currentUser } = useAuth();
  const [step, setStep] = useState<FreeStep>("locating");
  const [lastSaved, setLastSaved] = useState<TrekkinActivity | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailFromHistory, setDetailFromHistory] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const activeUid = useRef<string | undefined>(undefined);
  const requestFixAndStart = async () => {
    if (!currentUser || locating) return;
    setLocating(true);
    setLocError(null);
    setPermissionDenied(false);
    try {
      // P0-2: distinguir permiso denegado de fix no disponible (iOS/Expo Go).
      const hasPermission = await locationService.hasForegroundPermission();
      if (activeUid.current !== currentUser.uid) return;
      if (!hasPermission) {
        const granted = await locationService.requestForegroundPermission();
        if (activeUid.current !== currentUser.uid) return;
        if (!granted) {
          setPermissionDenied(true);
          setLocError(
            Platform.OS === "web"
              ? "Permiso de ubicación denegado. Permite la ubicación para este sitio y reintenta. Si el aviso persiste, recarga la página y vuelve a Grabar."
              : "Permiso de ubicación denegado. Activa la ubicación de Trekkin en Ajustes y vuelve a intentarlo.",
          );
          return;
        }
      }
      // P0-2: hasta 3 intentos de fix; se acepta el último aunque la calidad
      // no pase el check (la semilla puede quedar vacía y el watch la reemplaza).
      let candidate: FreeRecordingPosition | null = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const pos = await locationService.getCurrentPosition({
          accuracy: Location.Accuracy.High,
        });
        if (activeUid.current !== currentUser.uid) return;
        if (!pos) continue;
        candidate = {
          lat: pos.latitude,
          lng: pos.longitude,
          altitude: pos.altitude,
          accuracy: pos.accuracy ?? null,
          fixTimestamp: pos.timestamp ?? null,
        };
        if (seedQualityCheck(candidate).ok) break;
      }
      if (!candidate) {
        setLocError(
          "No se pudo obtener tu ubicación GPS. Sal al aire libre, espera unos segundos y reintenta.",
        );
        return;
      }
      const ok = await useActivityStore
        .getState()
        .startFreeRecording(candidate, currentUser.uid, currentUser.displayName);
      if (ok) {
        setStep("tracking");
      } else {
        setLocError(useActivityStore.getState().error ?? "No se pudo iniciar la grabación GPS.");
      }
    } catch {
      setLocError("No se pudo iniciar el GPS. Revisa los permisos y vuelve a intentarlo.");
    } finally {
      setLocating(false);
    }
  };

  useEffect(() => {
    let active = true;
    activeUid.current = currentUser?.uid;
    const boot = async () => {
      const current = useActivityStore.getState().live;
      const currentAction = freeRecordingBootAction(current);
      if (currentAction === "resume" && current?.userId === currentUser?.uid) {
        if (active) setStep("tracking");
        return;
      }
      if (currentAction === "blocked" || currentAction === "resume") {
        if (active) {
          setLocError("Ya existe una grabación en curso. Reanúdala antes de iniciar otra.");
        }
        return;
      }
      try {
        await useActivityStore.getState().restoreLiveSession();
      } catch (error: unknown) {
        if (active) {
          setLocError(
            error instanceof Error ? error.message : "No se pudo recuperar la grabación local.",
          );
        }
        return;
      }
      if (!active) return;
      const restored = useActivityStore.getState().live;
      const restoredAction = freeRecordingBootAction(restored);
      if (restoredAction === "resume" && restored?.userId === currentUser?.uid) {
        setStep("tracking");
        return;
      }
      if (restoredAction === "blocked" || restoredAction === "resume") {
        setLocError("Ya existe una grabación en curso. Reanúdala antes de iniciar otra.");
        return;
      }
      void requestFixAndStart();
    };
    void boot();
    return () => {
      active = false;
      activeUid.current = undefined;
    };
  }, [currentUser?.uid]);

  if (!currentUser) return null;

  const handleFinished = (result: FinishActivityResult) => {
    setLastSaved(result.saved);
    setStep("result");
  };

  const handleDone = async () => {
    await useActivityStore.getState().clearLive();
    setLastSaved(null);
    setStep("locating");
    if (onClose) onClose();
  };

  const goBack = async () => {
    if (step === "detail") {
      setDetailId(null);
      setStep(detailFromHistory ? "history" : "result");
      return;
    }
    if (step === "history") {
      setStep("result");
      return;
    }
    if (step === "tracking") {
      // Pausa la grabación al salir para detener el GPS y no perder el track guardado.
      const { live, finishing, pauseActivity } = useActivityStore.getState();
      if (finishing || (live?.phase === "in_progress" && !(await pauseActivity()))) return;
    }
    if (onClose) onClose();
  };

  return (
    <ActivityShell step={step} title={TITLES[step]} onBack={goBack}>
      {step === "locating" && (
        <ScrollView contentContainerStyle={styles.center}>
          {locating || !locError ? (
            <>
              <ActivityIndicator color={AndeanTheme.colors.primaryDark} size="large" />
              <Text style={styles.centerTitle}>Obteniendo tu ubicación GPS…</Text>
              <Text style={styles.centerText}>
                Quédate al aire libre unos segundos para mejorar la precisión.
              </Text>
            </>
          ) : (
            <>
              <Crosshair size={32} color={AndeanTheme.colors.fieldIcon} />
              <Text style={styles.centerTitle}>Graba desde donde estás</Text>
              <Text style={styles.centerText}>
                Usaremos tu ubicación GPS actual como punto inicial. No necesitas planificar ni
                elegir destino.
              </Text>
              <View accessibilityRole="alert" style={styles.errorBanner}>
                <AlertTriangle size={14} color={AndeanTheme.colors.errorText} />
                <Text style={styles.errorText}>{locError}</Text>
              </View>
              {permissionDenied && <ForegroundLocationSettings onGranted={requestFixAndStart} />}
              <Pressable
                onPress={requestFixAndStart}
                style={({ pressed }) => [styles.startBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Obtener ubicación e iniciar grabación"
              >
                <Text style={styles.startBtnText}>Reintentar</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      )}

      {step === "tracking" && (
        <TrackingView
          onFinish={handleFinished}
          watchOptions={RECORDING_WATCH_OPTIONS}
          mode="free"
        />
      )}

      {step === "result" && lastSaved && (
        <ResultView
          saved={lastSaved}
          onViewTrack={() => {
            setDetailId(null);
            setDetailFromHistory(false);
            setStep("detail");
          }}
          onGoHistory={() => setStep("history")}
          onClose={handleDone}
        />
      )}

      {step === "history" && (
        <HistoryView
          onSelect={(id) => {
            setDetailId(id);
            setDetailFromHistory(true);
            setStep("detail");
          }}
        />
      )}

      {step === "detail" &&
        (detailId ? (
          <ActivityDetailView
            onRepeatReady={onRepeatReady}
            id={detailId}
            onBack={() => {
              setDetailId(null);
              setStep("history");
            }}
          />
        ) : lastSaved ? (
          <ActivityDetailView onRepeatReady={onRepeatReady} activity={lastSaved} onBack={() => setStep("result")} />
        ) : null)}
    </ActivityShell>
  );
};

const styles = StyleSheet.create({
  center: {
    flexGrow: 1,
    alignSelf: "center",
    width: "100%",
    maxWidth: 540,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  centerTitle: {
    color: AndeanTheme.colors.ink,
    fontSize: 16,
    fontWeight: "900",
    textAlign: "center",
  },
  centerText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.errorBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.errorBorder,
    borderRadius: 12,
    padding: 10,
  },
  errorText: { color: AndeanTheme.colors.errorText, fontSize: 13, flex: 1 },
  startBtn: {
    minHeight: AndeanTheme.touchTarget,
    backgroundColor: AndeanTheme.colors.cta,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 24,
    marginTop: 8,
  },
  startBtnText: {
    color: AndeanTheme.colors.white,
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 0.6,
  },
  pressed: { opacity: 0.8 },
});
