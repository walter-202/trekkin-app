import assert from "node:assert/strict";
import type { ImagePickerOptions } from "expo-image-picker";
import { CreateCheckpointSchema, type CheckpointPhotoDraft } from "../core/domain/activity.schemas";

const file = "file:///cache/photo.HEIC?source=camera";
const documents = "file:///Documents/";
const stored = new Map<string, number>();
let permission = { granted: false, canAskAgain: true };
let launches = 0;
let canceled = false;
let size = 1024;
let copyError = false;
let requests = 0;
let failPicker = false;
const platform = { OS: "android", Version: 35 };
const pendingKey = "trekkin-checkpoint-photo-picker";
const storage = new Map<string, string>();
const draft: CheckpointPhotoDraft = {
  activityId: "expedition-1", userId: "user-1", lat: -16.5, lng: -68.1,
  name: "Mirador", notes: "Punto de agua", category: "agua",
};
let pickerDraft: string | undefined;
let pendingResult: unknown;

function mock(path: string, exports: unknown) {
  require.cache[require.resolve(path)] = { exports } as NodeJS.Module;
}

async function choose(options: ImagePickerOptions) {
  launches++;
  pickerDraft = storage.get(pendingKey);
  if (failPicker) throw Object.assign(new Error("User rejected permissions"), { code: "ERR_USER_REJECTED_PERMISSIONS" });
  assert.deepEqual(options.mediaTypes, ["images"]);
  if (canceled) return { canceled: true, assets: null };
  return { canceled: false, assets: [{ type: "image", uri: file }] };
}

mock("react-native", { Platform: platform });
mock("../infrastructure/persistence/storage", {
  appStorage: {
    getItem: async (key: string) => storage.get(key),
    setItemStrict: async (key: string, data: string) => storage.set(key, data),
    removeItem: async (key: string) => storage.delete(key),
  },
});
mock("expo-image-picker", {
  getCameraPermissionsAsync: async () => permission,
  requestCameraPermissionsAsync: async () => { requests++; return permission; },
  getPendingResultAsync: async () => {
    const result = pendingResult;
    pendingResult = null;
    return result;
  },
  launchCameraAsync: choose,
  // The system picker grants access to just the selected image.
  launchImageLibraryAsync: choose,
});

mock("expo-file-system/legacy", {
  documentDirectory: documents,
  makeDirectoryAsync: async (uri: string) => {
    assert.equal(uri, documents + "trekkin/checkpoints/");
  },
  copyAsync: async ({ from, to }: { from: string; to: string }) => {
    assert.equal(from, file);
    stored.set(to, size);
    if (copyError) throw new Error("no space");
  },
  getInfoAsync: async (uri: string) => ({ exists: stored.has(uri), size: stored.get(uri) }),
  deleteAsync: async (uri: string) => stored.delete(uri),
});

const { photoService } = require("../infrastructure/media/photoService") as typeof import("../infrastructure/media/photoService");

async function main() {
  await assert.rejects(photoService.takePhoto(), /Permite el acceso/);
  permission.canAskAgain = false;
  await assert.rejects(photoService.takePhoto(), /Ajustes/);
  assert.equal(launches, 0);
  assert.equal(requests, 1, "a permanently denied permission directs to Settings without asking again");
  permission = { granted: true, canAskAgain: true };
  canceled = true;
  assert.equal(await photoService.takePhoto(draft), null);
  assert.deepEqual(JSON.parse(pickerDraft!), draft);
  assert.equal(storage.size, 0, "canceling removes the unfinished draft");
  assert.equal(await photoService.pickFromLibrary(), null);
  canceled = false;
  platform.Version = 28;
  failPicker = true;
  await assert.rejects(photoService.takePhoto(draft), /cámara y almacenamiento/);
  assert.equal(storage.size, 0);
  platform.Version = 35;
  failPicker = false;
  const photo = await photoService.takePhoto(draft);
  assert.ok(photo);
  assert.equal((await photoService.pickFromLibrary(draft))?.uri, file);
  assert.deepEqual(JSON.parse(pickerDraft!), draft);
  assert.equal(requests, 1, "camera grant is reused and gallery does not require broad permission");
  const snapshot = pickerDraft!;
  const recreate = (activityId: string, userId: string) => {
    storage.set(pendingKey, snapshot);
    pendingResult = { canceled: false, assets: [{ type: "image", uri: file }] };
    return photoService.recover(activityId, userId);
  };
  assert.equal(await recreate(draft.activityId, "another-user"), null);
  assert.equal(await recreate("another-activity", draft.userId), null);
  assert.equal(storage.size, 0);
  assert.equal(pendingResult, null, "results from a different session must be discarded");
  const recovered = await recreate(draft.activityId, draft.userId);
  assert.deepEqual(recovered?.draft, draft, "activity recreation preserves text, category and original GPS fix");
  assert.equal(recovered?.photo?.uri, file);
  assert.equal(await photoService.recover(draft.activityId, draft.userId), null);
  storage.set(pendingKey, snapshot);
  pendingResult = { code: "PICKER_FAILED", message: "Image unavailable" };
  assert.deepEqual(await photoService.recover(draft.activityId, draft.userId), { draft, photo: null });
  storage.set(pendingKey, snapshot);
  pendingResult = { canceled: false, assets: [{ uri: file, type: "video" }] };
  assert.deepEqual(await photoService.recover(draft.activityId, draft.userId), { draft, photo: null });
  storage.set(pendingKey, "broken record");
  assert.equal(await photoService.recover(draft.activityId, draft.userId), null);
  assert.equal(storage.size, 0);
  platform.OS = "ios";
  assert.equal((await photoService.takePhoto(draft))?.uri, file);
  assert.equal(pickerDraft, undefined, "iOS does not need an Android recovery record");
  assert.equal(stored.size, 0, "discarding a draft must not leave files behind");

  let saved = "";
  assert.ok(await photoService.saveWithCheckpoint(photo, async (photoUrl) => {
    saved = CreateCheckpointSchema.parse({
      name: "Mirador", lat: -16.5, lng: -68.1, category: "vista", photoUrl,
    }).photoUrl!;
    return true;
  }));
  assert.match(saved, /^file:\/\/\/Documents\/trekkin\/checkpoints\/cp-.+\.heic$/);
  const previous = saved.replace(documents, "file:///old-sandbox/Documents/");
  assert.equal((await photoService.open(previous))?.uri, saved);
  assert.equal(await photoService.open("file:///missing.jpg"), null);
  stored.set(saved, 0);
  assert.equal(await photoService.open(saved), null, "ignore a damaged zero-length image");
  stored.set(saved, 1024);

  assert.equal(await photoService.saveWithCheckpoint(photo, async () => false), false);
  await assert.rejects(photoService.saveWithCheckpoint(photo, async () => {
    throw new Error("autosave failed");
  }), /autosave failed/);
  size = 0;
  await assert.rejects(photoService.saveWithCheckpoint(photo, async () => true), /guardar la foto/);
  copyError = true;
  await assert.rejects(photoService.saveWithCheckpoint(photo, async () => true), /guardar la foto/);
  assert.deepEqual([...stored.keys()], [saved], "no partial copies or failed checkpoints");
  assert.ok(await photoService.saveWithCheckpoint(null, async (ref) => ref === undefined));
  console.log("HU-12 · adaptadores simulados Android API 28 y 35, iOS, reinicio de Activity y aislamiento por cuenta y recorrido OK");
  console.log("HU-12 · permisos, cancelación, copia local, lectura, limpieza y parada sin foto OK");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
