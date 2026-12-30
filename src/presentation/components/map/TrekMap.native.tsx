import * as FileSystem from "expo-file-system/legacy";
import { DEFAULT_MAP_THEME } from "../../../infrastructure/map/mapStyle";
import React, { useEffect, useMemo, useRef } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { AndeanTheme } from "../../theme";
import type { TrekMapProps } from "./TrekMap.types";
import { buildTrekMapScene } from "./buildTrekMapScene";
import { sameWaypoint } from "./waypointHandle";
import { buildTrekMapHtml } from "./trekMapDocument";
import type { MapToHostEvent } from "../../../infrastructure/map/mapBridge";

/**
 * MapLibre GL JS en WebView — Android + iOS (Expo Go, sin Google Maps SDK).
 */
export const TrekMap: React.FC<TrekMapProps> = (props) => {
  const {
    height = 280,
    style,
    interactive = true,
    accessibilityLabel,
    children,
    onPress,
    onPressCoordinate,
    onMapReady,
    onMapError,
    mapTheme = DEFAULT_MAP_THEME,
  } = props;

  // El documento se reconstruye solo si cambia el pack offline inicial;
  // los cambios de tema online se aplican in-place vía __TREKKIN_APPLY.
  const scene = useMemo(() => buildTrekMapScene(props), [props]);
  const initialPack = scene.offlinePack?.protocolUrl ?? null;
  const initialThemeRef = useRef(mapTheme);
  const html = useMemo(
    () => buildTrekMapHtml(initialThemeRef.current, initialPack),
    [initialPack],
  );

  const webRef = useRef<WebView<object>>(null);
  const readyRef = useRef(false);
  const apply = (next = scene): void => {
    webRef.current?.injectJavaScript(
      `try{window.__TREKKIN_APPLY(${JSON.stringify(next)});}catch(e){} true;`,
    );
  };

  useEffect(() => {
    readyRef.current = false;
  }, [html]);

  useEffect(() => {
    if (readyRef.current) apply(scene);
  }, [scene]);

  const onMessage = (event: WebViewMessageEvent): void => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as MapToHostEvent;
      if (msg.type === "packRange") {
        const { requestId, offset, length } = msg.payload;
        const path = props.offlinePackPath;
        if (!path?.startsWith("file://") || !Number.isSafeInteger(requestId))
          return;
        const webView = webRef.current;
        const reply = (base64: string | null) => {
          if (webView && webRef.current === webView) {
            webView.injectJavaScript(
              `window.__TREKKIN_RANGE?.(${requestId},${JSON.stringify(base64)});true;`,
            );
          }
        };
        if (
          !Number.isSafeInteger(offset) ||
          offset < 0 ||
          !Number.isSafeInteger(length) ||
          length <= 0 ||
          length > 8 * 1024 * 1024
        ) {
          reply(null);
          return;
        }
        void FileSystem.readAsStringAsync(path, {
          encoding: FileSystem.EncodingType.Base64,
          position: offset,
          length,
        }).then(reply, () => reply(null));
        return;
      }
      if (msg.type === "requestScene" || msg.type === "mapReady") {
        if (!readyRef.current) {
          readyRef.current = true;
          apply();
        }
        if (msg.type === "mapReady") onMapReady?.(Boolean(msg.payload?.offlinePackReady));
        return;
      }
      if (msg.type === "waypointMove" && interactive) {
        const { from, lat, lng } = msg.payload;
        if (sameWaypoint(from, scene.editableWaypoint)) {
          props.onMoveWaypoint?.(from.index, { lat, lng });
        }
        return;
      }
      if (msg.type === "mapPress" && interactive) {
        onPress?.(msg.payload);
        onPressCoordinate?.(msg.payload);
        return;
      }
      if (msg.type === "error") {
        onMapError?.(new Error(msg.payload.message));
      }
    } catch (error) {
      onMapError?.(
        error instanceof Error
          ? error
          : new Error("Respuesta inválida del mapa."),
      );
    }
  };

  const containerStyle: StyleProp<ViewStyle> = [
    styles.container,
    { height },
    style,
  ];

  return (
    <View
      style={containerStyle}
      accessibilityLabel={accessibilityLabel || "Mapa interactivo de la ruta"}
    >
      <WebView<object>
        key={initialPack ?? "online"}
        ref={webRef}
        source={{ html, baseUrl: "https://tiles.openfreemap.org" }}
        style={styles.webview}
        originWhitelist={["*"]}
        javaScriptEnabled
        domStorageEnabled
        allowFileAccess={false}
        scrollEnabled={false}
        nestedScrollEnabled
        overScrollMode="never"
        setSupportMultipleWindows={false}
        androidLayerType="hardware"
        onMessage={onMessage}
        onLoadEnd={() => {
          if (readyRef.current) apply();
        }}
        onError={() => {
          readyRef.current = false;
          onMapError?.(new Error("No se pudo cargar el mapa offline."));
        }}
      />
      {children}
    </View>
  );
};

export default TrekMap;

const styles = StyleSheet.create({
  container: {
    width: "100%",
    borderRadius: AndeanTheme.borderRadius.lg,
    overflow: "hidden",
    backgroundColor: AndeanTheme.colors.backgroundSecondary,
    position: "relative",
  },
  webview: {
    flex: 1,
    backgroundColor: AndeanTheme.colors.backgroundSecondary,
  },
});
