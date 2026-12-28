// Loaded only by the static production export, never in Metro or native builds.
async function registerOfflineShell() {
  if (!window.isSecureContext || !("serviceWorker" in navigator)) return;
  const workers = navigator.serviceWorker;
  const url = new URL("/trekkin-shell-sw.js", location.origin).href;
  const foreign = (worker) => worker && worker.scriptURL !== url;
  if (foreign(workers.controller)) return;
  const registrations = await workers.getRegistrations();
  if (registrations.some((r) => [r.active, r.installing, r.waiting].some(foreign))) return;
  await workers.register(url, { scope: "/", updateViaCache: "none" });
}

registerOfflineShell().catch(() => {
  console.warn("No se pudo preparar el inicio sin conexión en este navegador.");
});
