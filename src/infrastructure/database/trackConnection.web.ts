/** Web uses the store's AsyncStorage path, never a native SQLite worker. */
export function openNativeTrackDb(_name: string): never {
  throw new Error("SQLite nativo no está disponible en la web.");
}
