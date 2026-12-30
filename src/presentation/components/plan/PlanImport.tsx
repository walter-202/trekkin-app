import React, { useState } from 'react';
import { FileUp } from 'lucide-react-native';
import { ImportTrackFileUseCase } from '../../../core/application/plan/ImportTrackFile.usecase';
import { CoordinatesSchema } from '../../../core/domain/activity.schemas';
import { usePlanStore } from '../../../infrastructure/persistence/usePlanStore';
import { AndeanTheme as T } from '../../theme';
import { Banner, Button } from '../ui';
import { pickPlanFile } from './pickPlanFile';

/** El plan admite un trazado continuo con un máximo de 5000 puntos intermedios. */
export function PlanImport({ onImported }: { onImported: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const importPlan = async () => {
    if (busy) return;
    const before = usePlanStore.getState().plan;
    setBusy(true);
    setError(null);
    try {
      const file = await pickPlanFile();
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        setError('El archivo supera 2 MB. Reduce su tamaño e inténtalo de nuevo.');
        return;
      }
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (!ext || !['gpx', 'kml', 'csv'].includes(ext)) {
        setError('Elige un archivo GPX, KML o CSV.');
        return;
      }
      const { title, waypoints, description } = ImportTrackFileUseCase({
        fileContent: await file.text(),
        fileExtension: ext,
        simplify: false,
      });
      if (waypoints.length < 2 || waypoints.length > 5002) {
        setError('El trazado debe tener entre 2 y 5002 puntos.');
        return;
      }
      if (waypoints.some((p) => p.segmentStart)) {
        setError('El archivo contiene varios tramos. Importa un solo tramo continuo.');
        return;
      }
      const points = waypoints.map(({ lat, lng, altitude }) =>
        CoordinatesSchema.parse({ lat, lng, ...(altitude != null && { altitude }) })
      );
      // No sobrescribir otro borrador ni un trazado editado mientras se leía el archivo.
      const { plan, setPlanMeta } = usePlanStore.getState();
      if (!plan || plan !== before || plan.startPoint || plan.endPoint || plan.waypoints.length)
        return;
      setPlanMeta({
        description: plan.description || description?.slice(0, 5000),
        title:
          plan.title.trim() ||
          (title === 'Ruta Importada' ? file.name.replace(/\.[^.]+$/, '') : title).slice(0, 200),
        startPoint: { ...points[0], name: 'Inicio provisional' },
        endPoint: { ...points[points.length - 1], name: 'Destino provisional' },
        waypoints: points.slice(1, -1),
      });
      onImported();
    } catch {
      setError('No pudimos leer el trazado. Revisa el archivo y sus coordenadas.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        title="Importar GPX, KML o CSV"
        variant="outline-muted"
        loading={busy}
        onPress={importPlan}
        icon={<FileUp size={17} color={T.colors.cta} />}
      />
      {error && <Banner tone="error" message={error} />}
    </>
  );
}
