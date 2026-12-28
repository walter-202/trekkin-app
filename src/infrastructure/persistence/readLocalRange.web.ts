import { readMapRange } from "./offlineFiles.web";

export async function readLocalRange(path: string, offset: number, length: number): Promise<ArrayBuffer> {
  return (await readMapRange(path, offset, length)).data;
}
