// El selector de expo-file-system solo está disponible en dispositivos nativos.
export function pickPlanFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.gpx,.kml,.csv';
    let settled = false;
    let focusTimer: ReturnType<typeof setTimeout> | null = null;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      if (focusTimer) clearTimeout(focusTimer);
      window.removeEventListener('focus', onWindowFocus);
      resolve(file);
    };
    const onWindowFocus = () => {
      // Fallback para navegadores sin input.oncancel (ej. Safari < 16.4 / WebViews).
      if (focusTimer) clearTimeout(focusTimer);
      focusTimer = setTimeout(() => {
        finish(input.files?.[0] ?? null);
      }, 300);
    };
    input.onchange = () => finish(input.files?.[0] ?? null);
    input.oncancel = () => finish(null);
    window.addEventListener('focus', onWindowFocus);
    input.click();
  });
}
