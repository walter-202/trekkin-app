import type { DownloadProgressInfo } from "../../../core/application/offline/DownloadRouteOffline.usecase";
import { DOWNLOAD_STAGES } from "../../../core/domain/offline";

/** El porcentaje pertenece a un archivo. El paquete solo está listo tras el guardado. */
export function downloadProgress(progress: DownloadProgressInfo | null) {
  if (!progress) return { label: "Preparando descarga…", step: "", percent: null };
  const { stage, bytesWritten, bytesExpected, progressPercent } = progress;
  const step = `Paso ${DOWNLOAD_STAGES.indexOf(stage) + 1} de ${DOWNLOAD_STAGES.length}`;
  if (stage === "info") {
    return { label: "Guardando la ruta…", step, percent: null };
  }
  const file = stage === "map" ? "el mapa" : "el recorrido GPX";
  // Un 99,6 % redondeado no confirma que hayan llegado todos los bytes.
  if (bytesExpected && bytesWritten !== undefined && bytesWritten >= bytesExpected) {
    return { label: `Verificando ${file}…`, step, percent: null };
  }
  return {
    label: `Descargando ${file}…`,
    step,
    percent: progressPercent == null ? null : Math.min(progressPercent, 99),
  };
}
