import { RouteImage } from "./RouteArtwork";
import { formatDurationMinutes } from "../../utils/format";
import { difficultyLabels } from "./RouteCard";
import React, { useEffect, useState } from "react";
import { ActionSurface, Dialog, FadeSlideIn } from "../../components/ui";
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Platform,
  useWindowDimensions,
} from "react-native";
import {
  X,
  Link2,
  Copy,
  CheckCircle2,
  Share as ShareIcon,
} from "lucide-react-native";
import type { RouteModel } from "../../../core/domain/types";
import type { SharePayload } from "../../../core/domain/share.schemas";
import {
  ShareRouteUseCase,
  CopyShareLinkUseCase,
  PublishShareLinkUseCase,
  type ShareSheetResult,
} from "../../../core/application/share";
import { shareService } from "../../../infrastructure/share/shareService";
import { AndeanTheme } from "../../theme";

/**
 * HU-05 — Modal de compartir una ruta publicada (colocalizado en explore,
 * un solo uso). Dueño de su estado: genera el enlace, copia y comparte
 * vía usecases puros con puertos inyectados (shareService). Sin lógica de
 * negocio ni duplicación de Route.
 */
interface ShareModalProps {
  route: RouteModel;
  onClose: () => void;
}

interface ShareRoutes {
  buildShareUrl: (routeId: string) => string;
  copyToClipboard: (text: string) => Promise<void>;
  openShareSheet: (payload: SharePayload) => Promise<ShareSheetResult>;
}

function formatShareSummary(route: RouteModel): string {
  return [
    route.distanceKm.toFixed(1) + " km",
    formatDurationMinutes(route.durationMinutes),
    difficultyLabels[route.difficulty],
  ].join(" · ");
}

export const ShareModal: React.FC<ShareModalProps> = ({ route, onClose }) => {
  const { width } = useWindowDimensions();
  const centered = width >= 640;
  const [payload, setPayload] = useState<SharePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [shared, setShared] = useState(false);

  // Enlace único generado por puerto de plataforma (expo-linking).
  const routes: ShareRoutes = {
    buildShareUrl: (id) => shareService.buildShareUrl(id),
    copyToClipboard: (text) => shareService.copyToClipboard(text),
    openShareSheet: (p) => shareService.openShareSheet(p),
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    setPayload(null);
    setCopied(false);
    setShared(false);
    (async () => {
      try {
        const result = await ShareRouteUseCase({ route }, routes);
        if (alive) setPayload(result);
      } catch (err: any) {
        if (alive)
          setError(err?.message ?? "No se pudo generar el enlace de la ruta.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.id, route.status, route.title, route.region, route.distanceKm,
    route.durationMinutes, route.difficulty, attempt]);

  const handleCopy = async () => {
    if (!payload) return;
    setCopied(false);
    setError(null);
    try {
      await CopyShareLinkUseCase(payload, routes);
      setCopied(true);
    } catch {
      setError("No se pudo copiar el enlace. Intenta nuevamente.");
    }
  };

  const handleShareSheet = async () => {
    if (!payload) return;
    setShared(false);
    setError(null);
    try {
      const result = await PublishShareLinkUseCase(payload, routes);
      setShared(result === "shared");
    } catch {
      setError("No se pudo abrir el medio de envío. Intenta nuevamente.");
    }
  };

  return (
    <Dialog
      visible
      transparent
      animationType={centered ? "fade" : "slide"}
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, centered && styles.overlayCentered]}>
        <FadeSlideIn
          duration={190}
          offset={centered ? 10 : 14}
          style={[styles.sheetWrap, centered && styles.sheetWrapCentered]}
        >
          <ScrollView
            style={[styles.sheet, centered && styles.sheetCentered]}
            contentContainerStyle={styles.content}
            accessibilityLabel="Compartir ruta"
          >
          <View style={styles.header}>
            <Text style={styles.title}>Compartir ruta</Text>
            <ActionSurface
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Cerrar menú de compartir"
              hitSlop={8}
            >
              <X size={18} color={AndeanTheme.colors.inkSecondary} />
            </ActionSurface>
          </View>

          {error && (
            <Text accessibilityRole="alert" style={styles.errorText}>
              {error}
            </Text>
          )}
          {error && !payload && !loading && (
            <ActionSurface
              accessibilityRole="button"
              onPress={() => setAttempt((n) => n + 1)}
              style={({ pressed }) => [
                styles.actionBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.actionBtnText}>Reintentar</Text>
            </ActionSurface>
          )}
          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator color={AndeanTheme.colors.primary} />
              <Text style={styles.muted}>Generando enlace…</Text>
            </View>
          ) : payload ? (
            <>
              <View style={styles.preview}>
                <View style={styles.thumb}>
                  <RouteImage route={route} />
                </View>
                <View style={styles.routeCopy}>
                  <Text style={styles.routeTitle}>{route.title}</Text>
                  {route.region ? (
                    <Text style={styles.routeRegion}>{route.region}</Text>
                  ) : null}
                  <Text
                    style={styles.routeSummary}
                    accessibilityLabel="Resumen de la ruta a compartir"
                  >
                    {formatShareSummary(route)}
                  </Text>
                </View>
              </View>
              <View style={styles.linkBox}>
                <Link2 size={14} color={AndeanTheme.colors.primaryDark} />
                <Text style={styles.linkText} selectable>
                  {payload.url}
                </Text>
              </View>

              <ActionSurface
                onPress={handleCopy}
                style={({ pressed }) => [
                  styles.actionBtn,
                  pressed && styles.pressed,
                  copied && styles.actionBtnOn,
                  Platform.OS === "web" && !copied && styles.actionBtnPrimary,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Copiar enlace de la ruta"
              >
                {copied ? (
                  <>
                    <CheckCircle2
                      size={16}
                      color={AndeanTheme.colors.primaryDark}
                    />
                    <Text
                      style={styles.actionBtnTextOn}
                      accessibilityLiveRegion="polite"
                    >
                      Enlace copiado
                    </Text>
                  </>
                ) : (
                  <>
                    <Copy
                      size={16}
                      color={
                        Platform.OS === "web"
                          ? AndeanTheme.colors.white
                          : AndeanTheme.colors.ink
                      }
                    />
                    <Text
                      style={
                        Platform.OS === "web"
                          ? styles.actionBtnPrimaryText
                          : styles.actionBtnText
                      }
                    >
                      Copiar enlace
                    </Text>
                  </>
                )}
              </ActionSurface>

              {Platform.OS !== "web" ? (
                <ActionSurface
                  onPress={handleShareSheet}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    styles.actionBtnPrimary,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Compartir mediante el dispositivo"
                >
                  <ShareIcon size={16} color={AndeanTheme.colors.white} />
                  <Text style={styles.actionBtnPrimaryText}>Compartir…</Text>
                </ActionSurface>
              ) : null}

              {shared ? (
                <View style={styles.successBlock}>
                  <CheckCircle2
                    size={16}
                    color={AndeanTheme.colors.primaryDark}
                  />
                  <Text style={styles.successText}>
                    Ruta compartida exitosamente.
                  </Text>
                </View>
              ) : null}
            </>
          ) : null}

          {!loading && !error && copied ? (
            <Text style={styles.footnote}>
              Enlace listo para pegar en un mensaje.
            </Text>
          ) : null}
          </ScrollView>
        </FadeSlideIn>
      </View>
    </Dialog>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: AndeanTheme.colors.overlay,
    justifyContent: "flex-end",
  },
  overlayCentered: {
    justifyContent: "center",
    padding: AndeanTheme.spacing.lg,
  },
  sheetWrap: {
    width: "100%",
    maxWidth: 540,
    alignSelf: "center",
    maxHeight: "94%",
  },
  sheetWrapCentered: {
    maxWidth: 500,
  },
  sheet: {
    width: "100%",
    backgroundColor: AndeanTheme.colors.sheet,
    borderTopLeftRadius: AndeanTheme.borderRadius.xl,
    borderTopRightRadius: AndeanTheme.borderRadius.xl,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    flexGrow: 0,
  },
  sheetCentered: {
    borderRadius: AndeanTheme.borderRadius.xl,
    shadowColor: AndeanTheme.colors.black,
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.3,
    shadowRadius: 32,
    elevation: 12,
  },
  content: {
    padding: AndeanTheme.spacing.lg,
    gap: AndeanTheme.spacing.sm,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    color: AndeanTheme.colors.ink,
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 0.3,
  },
  closeBtn: {
    width: AndeanTheme.touchTarget,
    height: AndeanTheme.touchTarget,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
  },
  center: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 24,
  },
  muted: { color: AndeanTheme.colors.inkSecondary, fontSize: 12 },
  preview: {
    flexDirection: "row",
    alignItems: "center",
    gap: AndeanTheme.spacing.md,
  },
  thumb: {
    width: 68,
    height: 78,
    borderRadius: AndeanTheme.borderRadius.md,
    overflow: "hidden",
  },
  routeCopy: { flex: 1, gap: 4 },
  routeTitle: {
    color: AndeanTheme.colors.ink,
    fontSize: 14,
    fontWeight: "800",
  },
  routeRegion: {
    color: AndeanTheme.colors.successText,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  routeSummary: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  linkBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: AndeanTheme.borderRadius.md,
    paddingHorizontal: AndeanTheme.spacing.sm,
    paddingVertical: 10,
  },
  linkText: {
    flex: 1,
    color: AndeanTheme.colors.successText,
    fontSize: 12,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: AndeanTheme.borderRadius.md,
    paddingVertical: 13,
    minHeight: 48,
  },
  actionBtnOn: {
    backgroundColor: AndeanTheme.colors.successBg,
    borderColor: AndeanTheme.colors.primaryDark,
  },
  actionBtnPrimary: {
    backgroundColor: AndeanTheme.colors.cta,
  },
  pressed: { opacity: 0.8 },
  actionBtnText: {
    color: AndeanTheme.colors.ink,
    fontSize: 13,
    fontWeight: "800",
  },
  actionBtnTextOn: {
    color: AndeanTheme.colors.successText,
    fontSize: 13,
    fontWeight: "800",
  },
  actionBtnPrimaryText: {
    color: AndeanTheme.colors.white,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  errorText: {
    paddingVertical: AndeanTheme.spacing.sm,
    color: AndeanTheme.colors.errorText,
    fontSize: 12,
    fontWeight: "600",
  },
  successBlock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.successBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.successBorder,
    borderRadius: AndeanTheme.borderRadius.md,
    padding: 10,
  },
  successText: {
    flex: 1,
    color: AndeanTheme.colors.successText,
    fontSize: 12,
    fontWeight: "700",
  },
  footnote: {
    color: AndeanTheme.colors.fieldHint,
    fontSize: 10,
    textAlign: "center",
  },
});
