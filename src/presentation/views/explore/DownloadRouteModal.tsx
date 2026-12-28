import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  Modal,
  ScrollView,
  Platform,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import {
  Download,
  X,
  RefreshCw,
  CheckCircle2,
  MapPinned,
  Route,
  Info,
  HardDrive,
  WifiOff,
} from "lucide-react-native";
import type { RouteModel } from "../../../core/domain/types";
import type { OfflineRoute } from "../../../core/domain/offline";
import {
  formatBytes,
  isResumableDownloadError,
} from "../../../core/domain/offline";
import { EstimateRouteDownloadSizeUseCase } from "../../../core/application/offline/EstimateRouteDownloadSize.usecase";
import {
  CheckOfflineSpaceUseCase,
  type OfflineSpaceCheck,
} from "../../../core/application/offline/CheckOfflineSpace.usecase";
import {
  DownloadRouteOfflineUseCase,
  DOWNLOAD_STAGE_LABELS,
} from "../../../core/application/offline/DownloadRouteOffline.usecase";
import type { OfflineDownloadStage } from "../../../core/domain/offline";
import {
  supportsOfflineFiles,
  tileCacheDB,
} from "../../../infrastructure/persistence/tileCacheDB";
import { AndeanTheme } from "../../theme";

function downloadConfirmation() {
  if (Platform.OS !== "web")
    return "Mapa vectorial y recorrido GPX guardados en el dispositivo.";
  const shell = navigator.serviceWorker?.controller;
  const offline =
    shell?.state === "activated" &&
    new URL(shell.scriptURL).pathname === "/trekkin-shell-sw.js";
  return offline
    ? "Trekkin y la ruta están guardados en este navegador. Prueba a abrir Descargas en modo avión antes de salir."
    : "Guardada en este navegador. Mantén Trekkin abierto para consultar la ruta si pierdes la señal.";
}

interface DownloadRouteModalProps {
  route: RouteModel;
  visible: boolean;
  onClose: () => void;
  onCompleted: (record: OfflineRoute) => void;
}

type FlowState = "estimate" | "downloading" | "paused" | "done" | "error";

/**
 * HU-04 T2–T5 + T10–T11 — Flujo "Descargar ruta":
 * 1. Botón en el detalle (T2) → modal con tamaño estimado (T3/T4).
 * 2. Confirmación (T5) → descarga PMTiles+GPX y confirma el manifiesto (T7).
 * 3. Confirmación de completado (T11).
 */
export const DownloadRouteModal: React.FC<DownloadRouteModalProps> = ({
  route,
  visible,
  onClose,
  onCompleted,
}) => {
  const [flow, setFlow] = useState<FlowState>("estimate");
  const [stage, setStage] = useState<OfflineDownloadStage | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneRecord, setDoneRecord] = useState<OfflineRoute | null>(null);
  const [space, setSpace] = useState<OfflineSpaceCheck | null>(null);
  const [isReplacing, setIsReplacing] = useState(false);
  const [bytesWritten, setBytesWritten] = useState<number | null>(null);
  const [bytesExpected, setBytesExpected] = useState<number | null>(null);
  const [progressPercent, setProgressPercent] = useState<number | null>(null);
  const [resumedHint, setResumedHint] = useState(false);
  const attemptIdRef = useRef(0);

  const effectiveRoute = route;

  const estimateResult = useMemo(() => {
    try {
      return {
        estimate: EstimateRouteDownloadSizeUseCase(effectiveRoute),
        error: null,
      };
    } catch (error) {
      return {
        estimate: null,
        error:
          error instanceof Error
            ? error.message
            : "El paquete offline no está publicado.",
      };
    }
  }, [effectiveRoute]);
  const estimate = estimateResult.estimate;

  useEffect(() => {
    if (visible) {
      setFlow("estimate");
      setStage(null);
      setErrorMsg(null);
      setDoneRecord(null);
      setSpace(null);
      setIsReplacing(false);
      setBytesWritten(null);
      setBytesExpected(null);
      setProgressPercent(null);
      setResumedHint(false);
    } else {
      attemptIdRef.current += 1;
    }
    return () => {
      attemptIdRef.current += 1;
    };
  }, [visible]);

  // HU-04 — Gate de espacio: compara el estimado (2× si reemplaza un paquete
  // existente porque conserva la generación anterior hasta confirmar) con el
  // disco libre y bloquea Confirmar si no alcanza. `unknown` advierte sin bloquear.
  useEffect(() => {
    if (!visible || !estimate || !supportsOfflineFiles) return;
    let alive = true;
    (async () => {
      try {
        const replacing = await tileCacheDB.isDownloaded(route.id);
        const requiredBytes = replacing
          ? estimate.totalBytes * 2
          : estimate.totalBytes;
        const check = await CheckOfflineSpaceUseCase(requiredBytes, {
          getFreeDiskBytes: () => tileCacheDB.getFreeDiskBytes(),
        });
        if (alive) {
          setIsReplacing(replacing);
          setSpace(check);
        }
      } catch {
        if (alive) {
          setIsReplacing(false);
          setSpace(null);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [visible, estimate, route.id]);

  const handleClose = () => {
    attemptIdRef.current += 1;
    if (flow === "downloading") {
      void tileCacheDB.pauseActiveDownload(route.id);
    }
    onClose();
  };

  const pauseDownload = async () => {
    attemptIdRef.current += 1;
    await tileCacheDB.pauseActiveDownload(route.id);
    setErrorMsg(
      "Descarga en pausa. Tu avance parcial quedó guardado para reanudar.",
    );
    setFlow("paused");
  };

  const cancelDownload = async () => {
    attemptIdRef.current += 1;
    await tileCacheDB.cancelActiveDownload(route.id);
    setStage(null);
    setBytesWritten(null);
    setBytesExpected(null);
    setProgressPercent(null);
    setResumedHint(false);
    setErrorMsg(null);
    setFlow("estimate");
  };

  const startDownload = async () => {
    if (!supportsOfflineFiles) return;
    const attemptId = ++attemptIdRef.current;
    setFlow("downloading");
    setErrorMsg(null);
    setResumedHint(false);
    try {
      const record = await DownloadRouteOfflineUseCase(
        effectiveRoute,
        {
          downloadArtifact: (id, kind, metadata, generation, onProgress) =>
            tileCacheDB.downloadArtifact(
              id,
              kind,
              metadata,
              generation,
              onProgress,
            ),
          cleanupArtifact: (path) => tileCacheDB.cleanupArtifact(path),
          finalize: (id, r, files) => tileCacheDB.finalize(id, r, files),
        },
        {
          onStage: (s) => {
            if (attemptIdRef.current === attemptId) setStage(s);
          },
          onProgress: (p) => {
            if (attemptIdRef.current !== attemptId) return;
            setStage(p.stage);
            if (p.bytesWritten !== undefined) setBytesWritten(p.bytesWritten);
            if (p.bytesExpected !== undefined)
              setBytesExpected(p.bytesExpected);
            if (p.progressPercent !== undefined)
              setProgressPercent(p.progressPercent);
            if (p.resumed) setResumedHint(true);
          },
        },
      );
      if (attemptIdRef.current !== attemptId) return;
      setDoneRecord(record);
      setFlow("done");
      onCompleted(record);
    } catch (err: any) {
      if (attemptIdRef.current !== attemptId) return;
      // Corte de red → auto-pausa con avance conservado (reanuda por
      // artefacto); corrupción → error con reintento limpio.
      if (isResumableDownloadError(err)) {
        setErrorMsg(
          "Se perdió la conexión. Tu avance se conservó: reanuda cuando tengas red.",
        );
        setFlow("paused");
      } else {
        setErrorMsg(err?.message ?? "No se pudo descargar la ruta.");
        setFlow("error");
      }
    }
  };

  const spaceBlocked = space?.verdict === "insufficient";

  const stageLabel = stage
    ? DOWNLOAD_STAGE_LABELS[stage]
    : "Preparando descarga…";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
      accessibilityViewIsModal
    >
      <View style={styles.overlay}>
        <ScrollView
          style={styles.sheet}
          contentContainerStyle={styles.sheetContent}
          bounces={false}
        >
          <View style={styles.sheetHeader}>
            <View style={styles.sheetTitleRow}>
              <Download size={16} color={AndeanTheme.colors.primaryDark} />
              <Text style={styles.sheetTitle}>
                {supportsOfflineFiles ? "Descargar ruta" : "Mapa sin conexión"}
              </Text>
            </View>
            <Pressable
              onPress={handleClose}
              style={styles.close}
              accessibilityLabel="Cerrar"
              accessibilityRole="button"
              hitSlop={8}
            >
              <X size={18} color={AndeanTheme.colors.inkSecondary} />
            </Pressable>
          </View>

          <Text style={styles.routeName}>{route.title}</Text>

          {flow === "estimate" ? (
            <>
              <View style={styles.sizeBox}>
                {" "}
                <Text style={styles.section}>TAMAÑO ESTIMADO</Text>
                <Text style={styles.sizeTotal}>
                  {estimate
                    ? formatBytes(estimate.totalBytes)
                    : "No disponible"}
                </Text>
                <Text style={styles.sizeHint}>
                  {estimateResult.error ??
                    "Incluye el mapa, el recorrido y la información de la ruta."}
                </Text>
              </View>
              {estimate ? (
                <View style={styles.breakdown}>
                  {supportsOfflineFiles ? (
                    <View style={styles.breakRow}>
                      <HardDrive
                        size={13}
                        color={AndeanTheme.colors.primaryDark}
                      />
                      <Text style={styles.breakLabel}>
                        {Platform.OS === "web"
                          ? "Espacio en el navegador"
                          : "Espacio libre en el dispositivo"}
                      </Text>
                      <Text style={styles.breakValue}>
                        {space
                          ? space.freeBytes == null
                            ? "No verificado"
                            : space.freeBytes >= 2 ** 30
                              ? (space.freeBytes / 2 ** 30).toFixed(1) + " GB"
                              : formatBytes(space.freeBytes)
                          : "Verificando…"}
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.mobileNotice}>
                      La descarga solo está disponible en la app móvil. Abre
                      esta ruta en Android o iOS y pulsa «Descargar» antes de
                      salir.
                    </Text>
                  )}
                  <View style={styles.breakRow}>
                    <MapPinned
                      size={13}
                      color={AndeanTheme.colors.primaryDark}
                    />
                    <Text style={styles.breakLabel}>Mapa sin conexión</Text>
                    <Text style={styles.breakValue}>
                      {formatBytes(estimate.mapBytes)}
                    </Text>
                  </View>
                  <View style={styles.breakRow}>
                    <Route size={13} color={AndeanTheme.colors.primaryDark} />
                    <Text style={styles.breakLabel}>GPX y trazado</Text>
                    <Text style={styles.breakValue}>
                      {formatBytes(estimate.trailBytes)}
                    </Text>
                  </View>
                  <View style={styles.breakRow}>
                    <Info size={13} color={AndeanTheme.colors.primaryDark} />
                    <Text style={styles.breakLabel}>
                      Información de la ruta
                    </Text>
                    <Text style={styles.breakValue}>
                      {formatBytes(estimate.infoBytes)}
                    </Text>
                  </View>
                </View>
              ) : null}
              {spaceBlocked && estimate ? (
                <View style={styles.errorBox}>
                  <HardDrive size={16} color={AndeanTheme.colors.danger} />
                  <Text style={styles.errorText}>
                    Espacio insuficiente: necesitas{" "}
                    {formatBytes(space?.requiredBytes ?? estimate.totalBytes)}
                    {isReplacing
                      ? " (2× para reemplazar el paquete actual)"
                      : ""}{" "}
                    y tienes {formatBytes(space?.freeBytes ?? 0)} libres. Libera
                    espacio e intenta de nuevo.
                  </Text>
                </View>
              ) : null}
              {supportsOfflineFiles && (
                <Pressable
                  onPress={startDownload}
                  disabled={!estimate || spaceBlocked}
                  style={[
                    styles.confirmBtn,
                    (!estimate || spaceBlocked) && styles.confirmDisabled,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Confirmar descarga de la ruta"
                >
                  <Download size={15} color={AndeanTheme.colors.white} />
                  <Text style={styles.confirmText}>Confirmar descarga</Text>
                </Pressable>
              )}
              <Pressable
                onPress={handleClose}
                style={styles.cancelBtn}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>
                  {supportsOfflineFiles ? "Cancelar" : "Entendido"}
                </Text>
              </Pressable>
            </>
          ) : null}

          {flow === "downloading" ? (
            <>
              <View style={styles.progressBox}>
                <ActivityIndicator color={AndeanTheme.colors.primaryDark} />
                <Text style={styles.progressLabel}>{stageLabel}</Text>
                <View
                  style={styles.progressTrack}
                  accessibilityRole="progressbar"
                  accessibilityValue={
                    progressPercent !== null
                      ? { min: 0, max: 100, now: progressPercent }
                      : undefined
                  }
                >
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width:
                          progressPercent !== null
                            ? `${Math.max(2, Math.min(100, progressPercent))}%`
                            : "25%",
                      },
                    ]}
                  />
                </View>
                <View style={styles.progressMetaRow}>
                  <Text style={styles.progressPercent}>
                    {progressPercent !== null
                      ? `${progressPercent}%`
                      : "Descargando…"}
                  </Text>
                  {bytesWritten !== null &&
                  bytesExpected !== null &&
                  bytesExpected > 0 ? (
                    <Text style={styles.progressBytes}>
                      {formatBytes(bytesWritten)} / {formatBytes(bytesExpected)}
                    </Text>
                  ) : bytesWritten !== null && bytesWritten > 0 ? (
                    <Text style={styles.progressBytes}>
                      {formatBytes(bytesWritten)}
                    </Text>
                  ) : null}
                </View>
                <Text style={styles.progressHint}>
                  {resumedHint
                    ? "Reanudando desde avance guardado…"
                    : "Descargando mapa, GPX y manifiesto…"}
                </Text>
              </View>
              <View style={styles.downloadBtnRow}>
                <Pressable
                  onPress={() => {
                    void pauseDownload();
                  }}
                  style={[styles.cancelBtn, styles.flexBtn]}
                  accessibilityRole="button"
                  accessibilityLabel="Pausar descarga"
                >
                  <Text style={styles.cancelText}>Pausar</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    void cancelDownload();
                  }}
                  style={[styles.cancelDangerBtn, styles.flexBtn]}
                  accessibilityRole="button"
                  accessibilityLabel="Cancelar descarga"
                >
                  <Text style={styles.cancelDangerText}>Cancelar</Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {flow === "paused" ? (
            <>
              <View style={styles.pausedBox}>
                <WifiOff size={20} color={AndeanTheme.colors.amber} />
                <View style={styles.pausedTextWrap}>
                  <Text style={styles.pausedTitle}>Descarga en pausa</Text>
                  <Text style={styles.pausedText}>{errorMsg}</Text>
                  {stage ? (
                    <Text style={styles.pausedStage}>
                      Avance conservado hasta: {DOWNLOAD_STAGE_LABELS[stage]}
                    </Text>
                  ) : null}
                </View>
              </View>
              <Pressable
                onPress={startDownload}
                style={styles.confirmBtn}
                accessibilityRole="button"
                accessibilityLabel="Reanudar descarga de la ruta"
              >
                <Download size={15} color={AndeanTheme.colors.white} />
                <Text style={styles.confirmText}>Reanudar</Text>
              </Pressable>
              <Pressable
                onPress={handleClose}
                style={styles.cancelBtn}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>Cerrar</Text>
              </Pressable>
            </>
          ) : null}

          {flow === "done" && doneRecord ? (
            <>
              <View style={styles.doneBox}>
                <CheckCircle2
                  size={28}
                  color={AndeanTheme.colors.primaryDark}
                />
                <Text style={styles.doneTitle}>¡Ruta descargada!</Text>
                <Text style={styles.doneHint}>
                  Disponible sin conexión en Descargas ·{" "}
                  {formatBytes(doneRecord.gpxBytes + doneRecord.pmtilesBytes)}
                </Text>
              </View>
              <View style={styles.doneMeta}>
                <HardDrive size={12} color={AndeanTheme.colors.fieldIcon} />
                <Text style={styles.doneMetaText}>
                  {downloadConfirmation()}
                </Text>
              </View>
              <Pressable
                onPress={handleClose}
                style={styles.confirmBtn}
                accessibilityRole="button"
              >
                <Text style={styles.confirmText}>Listo</Text>
              </Pressable>
            </>
          ) : null}

          {flow === "error" ? (
            <>
              <View style={styles.errorBox}>
                <RefreshCw size={20} color={AndeanTheme.colors.danger} />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
              <Pressable
                onPress={startDownload}
                style={styles.confirmBtn}
                accessibilityRole="button"
              >
                <Text style={styles.confirmText}>Reintentar</Text>
              </Pressable>
              <Pressable
                onPress={handleClose}
                style={styles.cancelBtn}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>Cancelar</Text>
              </Pressable>
            </>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(3, 12, 9, 0.75)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  sheet: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 20,
    flexGrow: 0,
    maxHeight: "100%",
  },
  sheetContent: {
    padding: AndeanTheme.spacing.lg,
    gap: AndeanTheme.spacing.md,
  },
  close: {
    width: AndeanTheme.touchTarget,
    height: AndeanTheme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sheetTitle: {
    color: AndeanTheme.colors.ink,
    fontSize: 15,
    fontWeight: "900",
  },
  routeName: { color: AndeanTheme.colors.inkSecondary, fontSize: 12 },
  section: {
    color: AndeanTheme.colors.fieldLabel,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  mobileNotice: {
    fontSize: AndeanTheme.typography.sizes.sm,
    lineHeight: 20,
    color: AndeanTheme.colors.inkSecondary,
    padding: AndeanTheme.spacing.md,
  },
  sizeBox: {
    backgroundColor: AndeanTheme.colors.successBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    gap: 4,
  },
  sizeTotal: {
    color: AndeanTheme.colors.cta,
    fontSize: 24,
    fontWeight: "900",
  },
  sizeHint: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    textAlign: "center",
  },
  breakdown: { gap: 6 },
  breakRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.field,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  breakLabel: { flex: 1, color: AndeanTheme.colors.inkSecondary, fontSize: 12 },
  breakValue: {
    color: AndeanTheme.colors.ink,
    fontSize: 12,
    fontWeight: "800",
  },
  confirmBtn: {
    minHeight: AndeanTheme.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.cta,
    borderRadius: 12,
    paddingVertical: 14,
  },
  confirmText: {
    color: AndeanTheme.colors.white,
    fontSize: 13,
    fontWeight: "800",
  },
  confirmDisabled: { opacity: 0.45 },
  cancelBtn: {
    minHeight: AndeanTheme.touchTarget,
    justifyContent: "center",
    backgroundColor: AndeanTheme.colors.field,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
  },
  cancelText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    fontWeight: "800",
  },
  progressBox: { alignItems: "center", gap: 10, paddingVertical: 14 },
  progressLabel: {
    color: AndeanTheme.colors.ink,
    fontSize: 14,
    fontWeight: "800",
  },
  progressTrack: {
    width: "100%",
    height: 8,
    borderRadius: AndeanTheme.borderRadius.full,
    backgroundColor: AndeanTheme.colors.fieldBorder,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: AndeanTheme.borderRadius.full,
    backgroundColor: AndeanTheme.colors.primaryDark,
  },
  progressMetaRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  progressPercent: {
    color: AndeanTheme.colors.primaryDark,
    fontSize: 12,
    fontWeight: "900",
  },
  progressBytes: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 11,
    fontWeight: "700",
  },
  progressHint: { color: AndeanTheme.colors.fieldHint, fontSize: 11 },
  downloadBtnRow: { flexDirection: "row", gap: 8 },
  flexBtn: { flex: 1 },
  cancelDangerBtn: {
    minHeight: AndeanTheme.touchTarget,
    justifyContent: "center",
    backgroundColor: AndeanTheme.colors.errorBg,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: AndeanTheme.colors.errorBorder,
  },
  cancelDangerText: {
    color: AndeanTheme.colors.errorText,
    fontSize: 12,
    fontWeight: "800",
  },
  doneBox: { alignItems: "center", gap: 8, paddingVertical: 10 },
  doneTitle: { color: AndeanTheme.colors.ink, fontSize: 16, fontWeight: "900" },
  doneHint: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    textAlign: "center",
  },
  doneMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: AndeanTheme.colors.field,
    borderRadius: 10,
    padding: 10,
  },
  doneMetaText: { flex: 1, color: AndeanTheme.colors.fieldHint, fontSize: 11 },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.errorBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.errorBorder,
    borderRadius: 10,
    padding: 10,
  },
  errorText: { flex: 1, color: AndeanTheme.colors.errorText, fontSize: 12 },
  pausedBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "rgba(250,204,21,0.10)",
    borderWidth: 1,
    borderColor: "rgba(217, 119, 6, 0.35)",
    borderRadius: 10,
    padding: 12,
  },
  pausedTextWrap: { flex: 1, gap: 4 },
  pausedTitle: {
    color: AndeanTheme.colors.amber,
    fontSize: 13,
    fontWeight: "800",
  },
  pausedText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  pausedStage: { color: AndeanTheme.colors.fieldHint, fontSize: 11 },
});
