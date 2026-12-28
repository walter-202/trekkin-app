import React, { useEffect, useRef } from "react";
import { ActivityIndicator } from "react-native";
import { photoService, type PhotoResult } from "../../../infrastructure/media/photoService";
import type { CheckpointPhotoDraft } from "../../../core/domain/activity.schemas";
import { CameraPermissionError } from "../../../infrastructure/media/photoPicker";
import { AndeanTheme } from "../../theme";

export interface CameraCaptureProps {
  draft: CheckpointPhotoDraft;
  onResult: (photo: PhotoResult | null, error?: string, needsSettings?: boolean) => void;
}

/** Only mounted after an explicit tap. Metro uses the live viewfinder on web. */
export function CameraCapture({ draft, onResult }: CameraCaptureProps) {
  const pending = useRef<Promise<PhotoResult | null> | null>(null);
  useEffect(() => {
    let active = true;
    // The Android camera must only launch once, even if effects are re-run.
    pending.current ??= photoService.takePhoto(draft);
    pending.current.then(
      (photo) => { if (active) onResult(photo); },
      (error: unknown) => {
        if (!active) return;
        const message = error instanceof CameraPermissionError
          ? error.message
          : "No se pudo abrir la cámara. Inténtalo de nuevo o usa la galería.";
        onResult(null, message, error instanceof CameraPermissionError && error.needsSettings);
      },
    );
    return () => { active = false; };
  }, [draft, onResult]);

  return <ActivityIndicator accessibilityLabel="Abriendo cámara" color={AndeanTheme.colors.primaryDark} />;
}
