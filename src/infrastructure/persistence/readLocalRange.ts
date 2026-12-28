import { File } from "expo-file-system";

/** Open each range independently. Concurrent tile reads must never share a cursor. */
export async function readLocalRange(path: string, offset: number, length: number): Promise<ArrayBuffer> {
  if (!path.startsWith("file://") || !Number.isSafeInteger(offset) || offset < 0 ||
      !Number.isSafeInteger(length) || length < 1 || length > 8 * 1024 * 1024) {
    throw new Error("Lectura de mapa fuera de rango.");
  }
  const handle = new File(path).open();
  try {
    handle.offset = offset;
    const bytes = await handle.readBytes(length);
    return bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer;
  } finally {
    handle.close();
  }
}
