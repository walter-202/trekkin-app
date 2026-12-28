import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Camera } from "lucide-react-native";
import { AndeanTheme } from "../../theme";
import { Button } from "../../components/ui";
import type { CameraCaptureProps } from "./CameraCapture";

function cameraError(error: unknown): string {
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "Permite el acceso a la cámara en el navegador o usa la galería.";
  }
  return "Cámara no disponible. Cierra otras aplicaciones que la usen o elige una foto de la galería.";
}

async function frame(video: HTMLVideoElement): Promise<Blob> {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1920 / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const context = canvas.getContext("2d");
  if (!context || !canvas.width || !canvas.height) throw new Error("Sin imagen.");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob?.size ? resolve(blob) : reject(), "image/jpeg", 0.85);
  });
}

export function CameraCapture({ onResult }: CameraCaptureProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      onResult(null, "Para usar la cámara abre la app con HTTPS o elige una foto de la galería.");
      return;
    }
    let stream: MediaStream | undefined;
    let active = true;
    const cancel = () => onResult(null);
    const visibility = () => { if (document.hidden) cancel(); };
    const ended = () => onResult(null, "La cámara se desconectó. Vuelve a intentarlo.");
    void navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1600 } },
    }).then(async (media) => {
      if (!active) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = media;
      stream.getVideoTracks().forEach((track) => track.addEventListener("ended", ended));
      element.srcObject = media;
      await element.play();
      if (active) setReady(true);
    }).catch((error) => {
      if (active) onResult(null, cameraError(error));
    });

    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", cancel);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", cancel);
      stream?.getTracks().forEach((track) => {
        track.removeEventListener("ended", ended);
        track.stop();
      });
      element.srcObject = null;
    };
  }, [onResult]);

  const capture = async () => {
    const element = video.current;
    if (!element || !ready || capturing) return;
    setCapturing(true);
    try {
      const file = await frame(element);
      if (element !== video.current) return;
      const uri = URL.createObjectURL(file);
      onResult({ uri, file, release: () => URL.revokeObjectURL(uri) });
    } catch {
      if (element === video.current) onResult(null, "No se pudo tomar la foto. Vuelve a intentarlo.");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">Foto de la parada</Text>
      <video
        aria-label="Vista previa de la cámara"
        muted
        playsInline
        ref={video}
        style={{ width: "100%", maxHeight: "50vh", borderRadius: AndeanTheme.borderRadius.md,
          backgroundColor: AndeanTheme.colors.background }}
      />
      <Text style={styles.hint} accessibilityLiveRegion="polite">
        {ready ? "La foto se guardará solo en este dispositivo." : "Esperando acceso a la cámara…"}
      </Text>
      <Button title="Tomar foto" onPress={capture} disabled={!ready} loading={capturing}
        icon={<Camera size={19} color={AndeanTheme.colors.white} />} />
      <Button title="Cancelar" accessibilityLabel="Cancelar captura" variant="outline-muted"
        onPress={() => onResult(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: AndeanTheme.spacing.md },
  title: { fontSize: AndeanTheme.typography.sizes.lg, color: AndeanTheme.colors.ink, fontWeight: "800" },
  hint: { fontSize: AndeanTheme.typography.sizes.sm, color: AndeanTheme.colors.inkSecondary },
});
