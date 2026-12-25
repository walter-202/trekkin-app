import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { ArrowLeft, Crosshair, AlertTriangle, X } from "lucide-react-native";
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
import { ResultView } from "../activity/ResultView";
import { HistoryView } from "../activity/HistoryView";
import { ActivityDetailView } from "../activity/ActivityDetailView";
import { freeRecordingBootAction } from "./freeRecordingBoot";
import { AndeanTheme } from "../../theme";

/**
 * HU-08 — Grabación libre: GRABAR RUTA sin plan, borrador ni destino.
 * locating → tracking → result → history / detail.
 * El punto inicial proviene del GPS actual del teléfono. Reutiliza
 * TrackingView / ResultView / HistoryView / store (autosave offline) sin tocar HU-06/07.
 */
type FreeStep = "locating" | "tracking" | "result" | "history" | "detail";

interface FreeRecordViewProps {
  onClose?: () => void;
}

export const FreeRecordView: React.FC<FreeRecordViewProps> = ({ onClose }) => {
  const { currentUser } = useAuth();
  const [step, setStep] = useState<FreeStep>("locating");
  const [lastSaved, setLastSaved] = useState<TrekkinActivity | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailFromHistory, setDetailFromHistory] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  const requestFixAndStart = async () => {
    if (!currentUser || locating) return;
    setLocating(true);
    setLocError(null);
    try {
      // P0-2: distinguir permiso denegado de fix no disponible (iOS/Expo Go).
      const hasPermission = await locationService.hasForegroundPermission();
      if (!hasPermission) {
        const granted = await locationService.requestForegroundPermission();
        if (!granted) {
          setLocError(
            "Permiso de ubicación denegado. Actívalo en Ajustes → Privacidad → Ubicación y vuelve a intentar.",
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
        .startFreeRecording(
          candidate,
          currentUser.uid,
          currentUser.displayName,
        );
      if (ok) {
        setStep("tracking");
      } else {
        setLocError(
          useActivityStore.getState().error ??
            "No se pudo iniciar la grabación GPS.",
        );
      }
    } finally {
      setLocating(false);
    }
  };

  useEffect(() => {
    let active = true;
    const boot = async () => {
      const current = useActivityStore.getState().live;
      const currentAction = freeRecordingBootAction(current);
      if (currentAction === "resume") {
        if (active) setStep("tracking");
        return;
      }
      if (currentAction === "blocked") {
        if (active) {
          setLocError(
            "Ya existe una grabación en curso. Reanúdala antes de iniciar otra.",
          );
        }
        return;
      }
      try {
        await useActivityStore.getState().restoreLiveSession();
      } catch (error: unknown) {
        if (active) {
          setLocError(
            error instanceof Error
              ? error.message
              : "No se pudo recuperar la grabación local.",
          );
        }
        return;
      }
      if (!active) return;
      const restored = useActivityStore.getState().live;
      const restoredAction = freeRecordingBootAction(restored);
      if (restoredAction === "resume") {
        setStep("tracking");
        return;
      }
      if (restoredAction === "blocked") {
        setLocError(
          "Ya existe una grabación en curso. Reanúdala antes de iniciar otra.",
        );
        return;
      }
      void requestFixAndStart();
    };
    void boot();
    return () => {
      active = false;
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

  const goBack = () => {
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
      void useActivityStore.getState().pauseActivity();
    }
    if (onClose) onClose();
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable
          onPress={goBack}
          style={styles.headerBtn}
          accessibilityLabel="Volver"
        >
          <ArrowLeft size={18} color={AndeanTheme.colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>GRABAR RUTA</Text>
        {onClose ? (
          <Pressable
            onPress={goBack}
            style={styles.headerBtn}
            accessibilityLabel="Cerrar"
          >
            <X size={18} color={AndeanTheme.colors.textSecondary} />
          </Pressable>
        ) : (
          <View style={styles.headerBtn} />
        )}
      </View>

      {/* Hoja blanca: locating/tracking/result/detail sobre hoja clara. */}
      <View style={styles.sheet}>
        {step === "locating" && (
          <View style={styles.center}>
            {locating ? (
              <>
                <ActivityIndicator
                  color={AndeanTheme.colors.primaryDark}
                  size="large"
                />
                <Text style={styles.centerTitle}>
                  Obteniendo tu ubicación GPS…
                </Text>
                <Text style={styles.centerText}>
                  Quédate al aire libre unos segundos para un fix preciso.
                </Text>
              </>
            ) : (
              <>
                <Crosshair size={32} color={AndeanTheme.colors.fieldIcon} />
                <Text style={styles.centerTitle}>Graba desde donde estás</Text>
                <Text style={styles.centerText}>
                  Usaremos tu ubicación GPS actual como punto inicial. No
                  necesitas planificar ni elegir destino.
                </Text>
                {locError && (
                  <View style={styles.errorBanner}>
                    <AlertTriangle
                      size={14}
                      color={AndeanTheme.colors.errorText}
                    />
                    <Text style={styles.errorText}>{locError}</Text>
                  </View>
                )}
                <Pressable
                  onPress={requestFixAndStart}
                  style={({ pressed }) => [
                    styles.startBtn,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Obtener ubicación e iniciar grabación"
                >
                  <Text style={styles.startBtnText}>
                    OBTENER UBICACIÓN E INICIAR
                  </Text>
                </Pressable>
              </>
            )}
          </View>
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
            onBack={() => setStep("result")}
          />
        )}

        {step === "detail" &&
          (detailId ? (
            <ActivityDetailView
              id={detailId}
              onBack={() => {
                setDetailId(null);
                setStep("history");
              }}
            />
          ) : lastSaved ? (
            <ActivityDetailView
              activity={lastSaved}
              onBack={() => setStep("result")}
            />
          ) : null)}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: AndeanTheme.colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    gap: 12,
  },
  headerBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: AndeanTheme.colors.card,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.border,
  },
  headerTitle: {
    flex: 1,
    color: AndeanTheme.colors.text,
    fontSize: 15,
    fontWeight: "900",
  },
  sheet: {
    flex: 1,
    backgroundColor: AndeanTheme.colors.sheet,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
  },
  center: {
    flex: 1,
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
    fontSize: 12,
    textAlign: "center",
    lineHeight: 17,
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
  errorText: { color: AndeanTheme.colors.errorText, fontSize: 11, flex: 1 },
  startBtn: {
    backgroundColor: AndeanTheme.colors.cta,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 24,
    marginTop: 8,
  },
  startBtnText: {
    color: AndeanTheme.colors.white,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.6,
  },
  pressed: { opacity: 0.8 },
});
