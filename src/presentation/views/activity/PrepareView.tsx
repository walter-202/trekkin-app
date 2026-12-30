import { useActivityMap } from "./useActivityMap";
import { ForegroundLocationSettings } from "./ForegroundLocationSettings";
import React, { useEffect, useRef, useState } from "react";
import { ActionSurface, Button, Dialog } from "../../components/ui";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
  Image,
} from "react-native";
import {
  Navigation,
  MapPin,
  Flag,
  Gauge,
  ListChecks,
  Play,
  AlertTriangle,
  CheckCircle2,
  WifiOff,
  Download,
} from "lucide-react-native";
import type { MapStatus } from "../../components/map/RouteMap";
import { ActivityMap } from "./ActivityMap";
import { MapThemeSelector } from "../../components/map/MapThemeSelector";
import { GetRoutePreviewPointsUseCase, hasDownloadPackage } from "../../../core/application/explore/RouteDetailSupport.usecase";
import { DEFAULT_MAP_THEME, type OnlineMapTheme } from "../../../infrastructure/map/mapStyle";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import {
  locationService,
  type GpsPosition,
} from "../../../infrastructure/location/locationService";
import { supportsOfflineFiles } from "../../../infrastructure/persistence/tileCacheDB";
import { routeService } from "../../../infrastructure/database/routeService";
import { routeDetailCache } from "../../../infrastructure/persistence/routeDetailCache";
import { DownloadRouteModal } from "../explore/DownloadRouteModal";
import { distanceM } from "../../../core/domain/calculations";
import { formatDurationMinutes } from "../../utils/format";
import type { PlannedPoint } from "../../../core/domain/plan";
import type { Coordinates, RouteModel } from "../../../core/domain/types";
import { AndeanTheme } from "../../theme";

/**
 * HU-06 — Vista de preparación de la actividad.
 * Muestra la información de la ruta, el mapa interactivo con brújula/cono de visión,
 * verificación pre-flight offline y advertencia de proximidad al punto de partida.
 */
interface PrepareViewProps {
  onBegin: () => Promise<void>;
  onClose?: () => void;
}

const DIFFICULTY_LABEL: Record<string, string> = {
  facil: "Fácil",
  moderado: "Moderado",
  dificil: "Difícil",
  experto: "Experto",
};

function toPlannedPoint(p: {
  name: string;
  lat: number;
  lng: number;
}): PlannedPoint {
  return { lat: p.lat, lng: p.lng, name: p.name };
}

export const PrepareView: React.FC<PrepareViewProps> = ({ onBegin }) => {
  const { height } = useWindowDimensions();
  const live = useActivityStore((s) => s.live);
  const [beginning, setBeginning] = useState(false);
  const [locationAttempt, setLocationAttempt] = useState(0);
  const error = useActivityStore((s) => s.error);

  const [position, setPosition] = useState<GpsPosition | null>(null);
  const [locating, setLocating] = useState(true);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [compassHeading, setCompassHeading] = useState<number | undefined>(
    undefined,
  );
  const headingRef = useRef<number | undefined>(undefined);
  const [mapStatus, setMapStatus] = useState<MapStatus>("loading");
  const [mapTheme, setMapTheme] = useState<OnlineMapTheme>(DEFAULT_MAP_THEME);
  const [routeTrail, setRouteTrail] = useState<Coordinates[]>([]);

  // HU-04: Verificación pre-flight offline
  const mapSource = useActivityMap(live?.route.routeId);
  const { map, checking, refresh } = mapSource;
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [remoteRoute, setRemoteRoute] = useState<RouteModel | null>(null);
  const [showFarConfirm, setShowFarConfirm] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      setLocating(true);
      setPosition(null);
      setLocationError(null);
      const pos = await locationService.getCurrentPosition().catch(() => null);
      if (!active) return;
      if (pos) {
        setPosition(pos);
      } else {
        setLocationError(
          "No se pudo obtener tu ubicación. Activa la ubicación para continuar.",
        );
      }
      setLocating(false);
    })();
    return () => {
      active = false;
    };
  }, [locationAttempt]);

  // Observador de orientación (brújula en tiempo real para el cono de visión)
  useEffect(() => {
    // The first permission dialog can still be open when this screen mounts.
    if (!position) return;
    let watch: { remove: () => void } | null = null;
    let active = true;
    void locationService
      .watchHeading((deg) => {
        if (!active) return;
        const prev = headingRef.current;
        if (prev != null && Math.abs(deg - prev) < 5) return;
        headingRef.current = deg;
        setCompassHeading(deg);
      })
      .then((sub) => {
        if (!active) sub?.remove();
        else watch = sub;
      });
    return () => {
      active = false;
      watch?.remove();
    };
  }, [position]);

  useEffect(() => {
    if (live?.route.fromDownload || live?.route.routeId.startsWith("free-")) {
      setRouteTrail([]);
      return;
    }
    const routeId = live?.route?.routeId;
    if (!routeId) return;
    let active = true;
    setRemoteRoute(null);
    setDownloadModalOpen(false);
    void (async () => {
      try {
        const full = await routeService.getRouteById(routeId);
        if (!active) return;
        if (full) {
          setRemoteRoute(full);
          try {
            setRouteTrail(GetRoutePreviewPointsUseCase(full));
            return;
          } catch {
            // Fall through to cache or snapshot waypoints.
          }
        }
      } catch {
        // Offline or network failure: try local route detail cache.
      }
      try {
        const cached = await routeDetailCache.get(routeId);
        if (!active) return;
        if (cached) {
          // El caché solo sirve para dibujar. Un paquete antiguo no habilita la descarga.
          try {
            setRouteTrail(GetRoutePreviewPointsUseCase(cached));
            return;
          } catch {
            // Fall through to snapshot waypoints.
          }
        }
      } catch {
        // Ignore cache read error.
      }
      if (!active) return;
      const fallback = live?.route?.waypoints ?? [];
      setRouteTrail(fallback.length >= 2 ? fallback : []);
    })();
    return () => {
      active = false;
    };
  }, [live?.route.fromDownload, live?.route?.routeId, live?.route?.waypoints]);

  if (!live) return null;
  const route = live.route;
  const downloadRoute = remoteRoute?.id === route.routeId && hasDownloadPackage(remoteRoute)
    ? remoteRoute
    : null;
  const trail = routeTrail.length >= 2 ? routeTrail : route.waypoints;
  const fitTo = [
    ...trail,
    { lat: route.startPoint.lat, lng: route.startPoint.lng },
    { lat: route.endPoint.lat, lng: route.endPoint.lng },
  ];

  let distanceToStartKm: number | null = null;
  if (position) {
    distanceToStartKm =
      distanceM(
        { lat: position.latitude, lng: position.longitude },
        { lat: route.startPoint.lat, lng: route.startPoint.lng },
      ) / 1000;
  }

  const isFarFromStart = distanceToStartKm != null && distanceToStartKm > 0.5;

  const begin = async () => {
    if (beginning || locating || !position) return;
    setBeginning(true);
    try {
      await onBegin();
    } finally {
      setBeginning(false);
    }
  };

  const handleBeginClick = () => {
    if (isFarFromStart) {
      setShowFarConfirm(true);
    } else {
      void begin();
    }
  };

  return (
    <>
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.mapBlock}>
        <ActivityMap
          onStatus={setMapStatus}
          source={mapSource}
          trail={trail}
          pointsOfInterest={route.checkpoints}
          start={toPlannedPoint(route.startPoint)}
          end={toPlannedPoint(route.endPoint)}
          currentLocation={
            position
              ? {
                  lat: position.latitude,
                  lng: position.longitude,
                  heading: compassHeading,
                }
              : undefined
          }
          fitTo={fitTo}
          followUser={false}
          mapTheme={mapTheme}
          height={Math.min(260, Math.max(185, height * 0.34))}
          accessibilityLabel={`Mapa de ${route.routeTitle}`}
        >
          <MapThemeSelector
            value={mapTheme}
            onChange={setMapTheme}
            offlinePackActive={Boolean(map)}
          />
        </ActivityMap>
      </View>

      {/* 2. Badge de estado offline o alerta de pre-flight */}
      {checking ? null : map && mapStatus === "trace" ? (
        <View style={styles.offlineWarningCard}>
          <WifiOff size={16} color={AndeanTheme.colors.warningText} />
          <Text style={[styles.offlineWarningText, { flex: 1 }]}>
            El mapa guardado no pudo abrirse. Revisa la descarga antes de salir.
          </Text>
        </View>
      ) : map ? (
        <View style={styles.offlineReadyCard}>
          <CheckCircle2 size={16} color={AndeanTheme.colors.primaryDark} />
          <Text style={styles.offlineReadyText}>
            {mapStatus !== "offline" ? "Comprobando mapa guardado…" : map.bundled
              ? "Mapa disponible en este dispositivo"
              : "Paquete offline listo · Mapa vectorial y GPX descargados"}
          </Text>
        </View>
      ) : !downloadRoute || !supportsOfflineFiles ? (
        <View style={styles.offlineWarningCard}>
          <WifiOff size={16} color={AndeanTheme.colors.warningText} />
          <Text style={[styles.offlineWarningText, { flex: 1 }]}>
            {downloadRoute ? "El mapa web necesita internet. Para usarlo sin conexión, descarga la ruta desde la app móvil." : "Mapa sin conexión no disponible. Necesitarás señal para consultar el mapa durante el recorrido."}
          </Text>
        </View>
      ) : (
        <View style={styles.offlineWarningCard}>
          <WifiOff size={16} color={AndeanTheme.colors.amber} />
          <View style={{ flex: 1 }}>
            <Text style={styles.offlineWarningTitle}>
              Sin mapa offline descargado
            </Text>
            <Text style={styles.offlineWarningText}>
              Para consultar el mapa si te quedas sin señal en la montaña, te sugerimos descargarlo antes de iniciar.
            </Text>
          </View>
          <ActionSurface
            onPress={() => setDownloadModalOpen(true)}
            style={styles.downloadActionBtn}
            accessibilityRole="button"
            accessibilityLabel="Descargar mapa offline"
          >
            <Download size={14} color={AndeanTheme.colors.white} />
            <Text style={styles.downloadActionText}>DESCARGAR</Text>
          </ActionSurface>
        </View>
      )}

      {/* 3. Advertencia de proximidad si el usuario está a >500m del startPoint */}
      {isFarFromStart ? (
        <View style={styles.proximityCard}>
          <AlertTriangle size={18} color={AndeanTheme.colors.amber} />
          <View style={{ flex: 1 }}>
            <Text style={styles.proximityTitle}>
              Estás a {distanceToStartKm != null ? distanceToStartKm.toFixed(2) : "0"} km del inicio
            </Text>
            <Text style={styles.proximityText}>
              El punto de partida es &quot;{route.startPoint.name}&quot;. Acércate a la salida antes de iniciar para registrar el recorrido previsto.
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.titleCard}>
        <Text style={styles.title}>{route.routeTitle}</Text>
        <View style={styles.chip}>
          <Gauge size={12} color={AndeanTheme.colors.amber} />
          <Text style={styles.chipText}>
            {DIFFICULTY_LABEL[route.difficulty] ?? route.difficulty}
          </Text>
        </View>
      </View>

      {route.description ? (
        <Text style={styles.description}>{route.description}</Text>
      ) : null}

      {route.photos && route.photos.length > 0 ? (
        <Image
          source={{ uri: route.photos[0] }}
          style={styles.photo}
          resizeMode="cover"
        />
      ) : null}

      <View style={styles.metricsCard}>
        <Text style={styles.metricRowLabel}>MÉTRICAS</Text>
        <View style={styles.metricRow}>
          <MapPin size={14} color={AndeanTheme.colors.inkSecondary} />
          <Text style={styles.metricLabel}>Distancia total</Text>
          <Text style={styles.metricValue}>
            {route.distanceKm.toFixed(1)} km
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Gauge size={14} color={AndeanTheme.colors.inkSecondary} />
          <Text style={styles.metricLabel}>Tiempo estimado</Text>
          <Text style={styles.metricValue}>
            {formatDurationMinutes(route.durationMinutes)}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <MapPin size={14} color={AndeanTheme.colors.inkSecondary} />
          <Text style={styles.metricLabel}>Punto de inicio</Text>
          <Text style={styles.metricValue}>
            {route.startPoint.name} · {route.startPoint.lat.toFixed(4)},{" "}
            {route.startPoint.lng.toFixed(4)}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Flag size={14} color={AndeanTheme.colors.amber} />
          <Text style={styles.metricLabel}>Punto final</Text>
          <Text style={styles.metricValue}>
            {route.endPoint.name} · {route.endPoint.lat.toFixed(4)},{" "}
            {route.endPoint.lng.toFixed(4)}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <ListChecks size={14} color={AndeanTheme.colors.inkSecondary} />
          <Text style={styles.metricLabel}>Paradas</Text>
          <Text style={styles.metricValue}>{route.checkpoints.length}</Text>
        </View>
      </View>

      <View style={styles.locationCard}>
        <Navigation size={14} color={AndeanTheme.colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={styles.locationLabel}>TU UBICACIÓN</Text>
          {locating ? (
            <View style={styles.locationInner}>
              <ActivityIndicator color={AndeanTheme.colors.primary} size="small" />
              <Text style={styles.muted}>Ubicándote…</Text>
            </View>
          ) : locationError ? (
            <>
              <Text accessibilityRole="alert" style={styles.locationError}>{locationError}</Text>
              <ForegroundLocationSettings onGranted={() => setLocationAttempt((n) => n + 1)} />
              <Button title="Reintentar GPS" variant="outline-green" onPress={() => setLocationAttempt((n) => n + 1)} />
            </>
          ) : (
            <Text style={styles.locationValue}>
              {position?.latitude.toFixed(5)}, {position?.longitude.toFixed(5)}
            </Text>
          )}
        </View>
      </View>

      {distanceToStartKm != null && (
        <View style={styles.distanceCard}>
          <Text style={styles.distanceLabel}>
            DISTANCIA APROX. HASTA EL INICIO
          </Text>
          <Text
            style={[
              styles.distanceValue,
              isFarFromStart && { color: AndeanTheme.colors.warningText },
            ]}
          >
            {distanceToStartKm.toFixed(2)} km
          </Text>
        </View>
      )}

      {error ? <Text accessibilityRole="alert" style={styles.locationError}>{error}</Text> : null}
      {/* Modal de confirmación si está lejos del inicio */}
      <Dialog
        visible={showFarConfirm}
        transparent
        onRequestClose={() => setShowFarConfirm(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconWrap}>
              <AlertTriangle size={24} color={AndeanTheme.colors.amber} />
            </View>
            <Text style={styles.modalTitle}>¿Iniciar lejos de la ruta?</Text>
            <Text style={styles.modalText}>
              Te encuentras a {distanceToStartKm?.toFixed(2)} km del punto inicial ({route.startPoint.name}).
              {"\n\n"}
              Si empiezas ahora, tu actividad incluirá el tramo de aproximación a la ruta.
            </Text>
            <View style={styles.modalActions}>
              <ActionSurface
                onPress={() => setShowFarConfirm(false)}
                style={[styles.modalBtn, styles.modalCancel]}
                accessibilityRole="button"
              >
                <Text style={styles.modalCancelText}>CANCELAR Y ACERCARME</Text>
              </ActionSurface>
              <ActionSurface
                onPress={() => {
                  setShowFarConfirm(false);
                  void begin();
                }}
                style={[styles.modalBtn, styles.modalConfirm]}
                accessibilityRole="button"
              >
                <Text style={styles.modalConfirmText}>INICIAR DE TODOS MODOS</Text>
              </ActionSurface>
            </View>
          </View>
        </View>
      </Dialog>

      {/* Modal de descarga offline HU-04 */}
      {downloadModalOpen && downloadRoute ? (
        <DownloadRouteModal
          route={downloadRoute}
          visible={downloadModalOpen}
          onClose={() => {
            setDownloadModalOpen(false);
          }}
          onCompleted={() => {
            refresh();
            setDownloadModalOpen(false);
          }}
        />
      ) : null}
    </ScrollView>
    <View style={styles.actionBar}>
      <Button
        disabled={locating || !position}
        title="INICIAR ACTIVIDAD"
        onPress={handleBeginClick}
        loading={beginning}
        icon={<Play size={16} color={AndeanTheme.colors.white} />}
        accessibilityLabel="Iniciar actividad"
      />
    </View>
    </>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  actionBar: { maxWidth: 780, width: "100%", alignSelf: "center", padding: 12, borderTopWidth: 1, borderColor: AndeanTheme.colors.fieldBorder },
  content: { alignSelf: "center", width: "100%", maxWidth: 780, padding: 16, paddingBottom: 16, gap: 12 },
  mapBlock: {
    borderRadius: AndeanTheme.borderRadius.lg,
    overflow: "hidden",
  },
  offlineReadyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: AndeanTheme.colors.successBg,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.successBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  offlineReadyText: {
    flex: 1,
    color: AndeanTheme.colors.successText,
    fontSize: 12,
    fontWeight: "700",
  },
  offlineWarningCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(245, 158, 11, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.35)",
    borderRadius: 12,
    padding: 12,
  },
  offlineWarningTitle: {
    color: AndeanTheme.colors.warningText,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  offlineWarningText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
  },
  downloadActionBtn: {
    minHeight: AndeanTheme.touchTarget,
    justifyContent: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: AndeanTheme.colors.cta,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  downloadActionText: {
    color: AndeanTheme.colors.white,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  proximityCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "rgba(245, 158, 11, 0.12)",
    borderWidth: 1,
    borderColor: AndeanTheme.colors.amber,
    borderRadius: 12,
    padding: 12,
  },
  proximityTitle: {
    color: AndeanTheme.colors.warningText,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  proximityText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 11,
    lineHeight: 15,
    marginTop: 3,
  },
  titleCard: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { flex: 1, color: AndeanTheme.colors.ink, fontSize: 16, fontWeight: "900" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  chipText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  description: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  photo: { width: "100%", height: 160, borderRadius: 12 },
  metricsCard: {
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 16,
    padding: 12,
    gap: 8,
  },
  metricRowLabel: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
    color: AndeanTheme.colors.fieldHint,
  },
  metricRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  metricLabel: { flex: 1, color: AndeanTheme.colors.inkSecondary, fontSize: 12 },
  metricValue: { maxWidth: "58%", textAlign: "right", color: AndeanTheme.colors.ink, fontSize: 12, fontWeight: "700" },
  locationCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    padding: 12,
  },
  locationInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  locationLabel: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
    color: AndeanTheme.colors.fieldHint,
  },
  locationValue: { color: AndeanTheme.colors.ink, fontSize: 12, marginTop: 2 },
  locationError: {
    color: AndeanTheme.colors.errorText,
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  muted: { color: AndeanTheme.colors.inkSecondary, fontSize: 12 },
  distanceCard: {
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    gap: 4,
  },
  distanceLabel: {
    color: AndeanTheme.colors.fieldHint,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  distanceValue: { color: AndeanTheme.colors.ink, fontSize: 20, fontWeight: "900" },
  modalOverlay: {
    flex: 1,
    backgroundColor: AndeanTheme.colors.overlay,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 18,
    padding: 20,
    alignItems: "center",
  },
  modalIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(245, 158, 11, 0.15)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  modalTitle: {
    color: AndeanTheme.colors.ink,
    fontSize: 17,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 8,
  },
  modalText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    marginBottom: 20,
  },
  modalActions: {
    width: "100%",
    gap: 10,
  },
  modalBtn: {
    minHeight: AndeanTheme.touchTarget,
    width: "100%",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalCancel: {
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
  },
  modalCancelText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  modalConfirm: {
    backgroundColor: AndeanTheme.colors.cta,
  },
  modalConfirmText: {
    color: AndeanTheme.colors.white,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
});
