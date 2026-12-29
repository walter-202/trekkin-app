import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  ActivityGpxExistsUseCase,
  DeleteActivityGpxUseCase,
  DownloadActivityGpxUseCase,
  SyncActivityGpxUseCase,
  activityGpxStoragePath,
  type ActivityGpxStoragePort,
} from "../core/application/activity/activityGpx";
import type { ActivityGpxMetadata } from "../core/domain/types";
import { activityGpxBody as webBody } from "../infrastructure/database/activityGpxBody";
import { activityGpxBody as nativeBody } from "../infrastructure/database/activityGpxBody.native";
import { stripUndefined } from "../infrastructure/database/sanitizeDoc";

class FakeStorage implements ActivityGpxStoragePort {
  files = new Map<string, Uint8Array>();
  uploads = 0;
  failUploads = 0;
  uploadError: Error | null = null;
  existsError: (Error & { code?: string }) | null = null;
  uploadedFileNames: string[] = [];

  async upload(input: {
    path: string;
    data: string | Uint8Array;
  }): Promise<{ byteSize: number }> {
    this.uploads += 1;
    this.uploadedFileNames.push(
      (input as { fileName?: string }).fileName ?? "",
    );
    if (this.failUploads > 0) {
      this.failUploads -= 1;
      throw this.uploadError ?? new Error("offline");
    }
    const bytes =
      typeof input.data === "string"
        ? new TextEncoder().encode(input.data)
        : input.data;
    this.files.set(input.path, bytes);
    return { byteSize: bytes.byteLength };
  }

  async download(path: string): Promise<Uint8Array> {
    const bytes = this.files.get(path);
    if (!bytes) throw new Error("not found");
    return bytes;
  }

  async exists(path: string): Promise<boolean> {
    if (this.existsError) {
      if (this.existsError.code === "storage/object-not-found") return false;
      throw this.existsError;
    }
    return this.files.has(path);
  }

  async delete(path: string): Promise<void> {
    this.files.delete(path);
  }
}

async function main() {
  const storage = new FakeStorage();
  const transitions: ActivityGpxMetadata[] = [];
  const payload = {
    userId: "user-1",
    activityId: "activity-1",
    fileName: "trekkin_Summit_2026-09-22.gpx",
    content: "<gpx/>",
  };
  const ports = (save: (metadata: ActivityGpxMetadata) => Promise<void>) => ({
    upload: storage.upload.bind(storage),
    download: storage.download.bind(storage),
    exists: storage.exists.bind(storage),
    delete: storage.delete.bind(storage),
    save,
  });
  const result = await SyncActivityGpxUseCase(payload, {
    ...ports(async (metadata) => {
      transitions.push(metadata);
    }),
  });
  assert.equal(result.metadata.status, "uploaded");
  assert.deepEqual(
    transitions.map((m) => m.status),
    ["pending", "uploading", "uploaded"],
  );
  assert.equal(
    result.metadata.storagePath,
    "users/user-1/activities/activity-1/activity.gpx",
  );
  assert.equal(result.metadata.fileName, "activity.gpx");
  assert.deepEqual(storage.uploadedFileNames, ["activity.gpx"]);
  assert.equal(result.metadata.byteSize, 6);
  assert.equal(storage.uploads, 1);

  // P0-1: ni el receipt sin hash ni el payload sin sha256 pueden producir
  // `sha256: undefined` explícito (Firestore rechaza undefined en gpx.sha256).
  assert.equal("sha256" in result.metadata, false);
  assert.equal(
    (transitions[transitions.length - 1] as unknown as Record<string, unknown>)
      .sha256,
    undefined,
  );
  assert.equal(
    "sha256" in (transitions[transitions.length - 1] as unknown as object),
    false,
  );

  // stripUndefined elimina undefined anidados antes de setDoc (defensa en profundidad).
  const sanitized = stripUndefined({
    isSynced: false,
    gpx: { storagePath: "p", sha256: undefined, byteSize: 4 },
    keep: undefined,
    list: [1, undefined, { a: undefined, b: 2 }],
  }) as Record<string, unknown>;
  assert.equal("keep" in sanitized, false);
  assert.deepEqual(sanitized.list, [1, { b: 2 }]);
  const gpx = sanitized.gpx as Record<string, unknown>;
  assert.equal("sha256" in gpx, false);
  assert.equal(gpx.byteSize, 4);

  const bytes = await DownloadActivityGpxUseCase(
    "user-1",
    "activity-1",
    storage,
  );
  assert.equal(new TextDecoder().decode(bytes), "<gpx/>");
  assert.equal(
    await ActivityGpxExistsUseCase("user-1", "activity-1", storage),
    true,
  );
  await DeleteActivityGpxUseCase("user-1", "activity-1", storage);
  assert.equal(
    await ActivityGpxExistsUseCase("user-1", "activity-1", storage),
    false,
  );

  storage.failUploads = 1;
  const failedTransitions: ActivityGpxMetadata[] = [];
  const failed = await SyncActivityGpxUseCase(payload, {
    ...ports(async (metadata) => {
      failedTransitions.push(metadata);
    }),
  });
  assert.equal(failed.metadata.status, "failed");
  assert.match(failed.error?.message ?? "", /offline/);
  assert.deepEqual(
    failedTransitions.map((m) => m.status),
    ["pending", "uploading", "failed"],
  );

  // Retrying the same owner-scoped path is idempotent and does not create chunks.
  const retry = await SyncActivityGpxUseCase(payload, {
    ...ports(async () => {}),
  });
  assert.equal(retry.metadata.status, "uploaded");
  assert.equal(storage.files.size, 1);

  // Storage permission / missing-bucket errors must propagate (no fake RAM success).
  storage.uploadError = Object.assign(new Error("storage/unauthorized"), {
    code: "storage/unauthorized",
  });
  storage.failUploads = 1;
  const authFailed = await SyncActivityGpxUseCase(
    { ...payload, activityId: "activity-2" },
    ports(async () => {}),
  );
  assert.equal(authFailed.metadata.status, "failed");
  assert.match(authFailed.error?.message ?? "", /unauthorized/);
  assert.equal(
    await ActivityGpxExistsUseCase("user-1", "activity-2", storage),
    false,
  );

  // exists() returns false only for storage/object-not-found and propagates other errors.
  storage.existsError = Object.assign(new Error("Object missing"), {
    code: "storage/object-not-found",
  });
  assert.equal(
    await ActivityGpxExistsUseCase("user-1", "activity-2", storage),
    false,
  );
  storage.existsError = Object.assign(new Error("Permission denied"), {
    code: "storage/unauthorized",
  });
  await assert.rejects(
    () => ActivityGpxExistsUseCase("user-1", "activity-2", storage),
    /Permission denied/,
  );
  storage.existsError = null;

  // Guard against reintroducing the silent in-memory fallback in the Firebase adapter.
  await assert.rejects(
    SyncActivityGpxUseCase(
      { ...payload, content: "" },
      ports(async () => {}),
    ),
    /contenido/,
  );
  const truncated = await SyncActivityGpxUseCase(
    { ...payload, content: "<gpx>Ñ</gpx>" },
    {
      ...ports(async () => {}),
      upload: async () => ({ byteSize: 12 }),
    },
  );
  assert.equal(truncated.metadata.status, "failed");
  assert.match(truncated.error?.message ?? "", /incompleta/);
  const unicode = await SyncActivityGpxUseCase(
    { ...payload, content: "<gpx>Ñ</gpx>" },
    ports(async () => {}),
  );
  assert.equal(unicode.metadata.byteSize, 13);
  assert.equal(unicode.metadata.status, "uploaded");

  // Native Firebase builds a multipart Blob. RN rejects typed arrays as Blob parts.
  const xml = "\uFEFF<gpx><name>Montaña 🏔️</name></gpx>\n";
  const encoded = new TextEncoder().encode(xml);
  for (const content of [xml, encoded]) {
    const synced = await SyncActivityGpxUseCase(
      { ...payload, content },
      {
        ...ports(async () => {}),
        upload: async (input) => {
          assert.equal(input.data, content);
          assert.deepEqual(webBody(input), encoded);
          const blob = nativeBody(input);
          assert.ok(blob instanceof Blob);
          assert.equal(blob.type, "application/gpx+xml");
          assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), encoded);
          return { byteSize: blob.size };
        },
      },
    );
    assert.ifError(synced.error);
    assert.equal(synced.metadata.status, "uploaded");
    assert.equal(synced.metadata.byteSize, encoded.byteLength);
  }

  const malformed = await SyncActivityGpxUseCase(
    { ...payload, content: new Uint8Array([0xc3, 0x28]) },
    {
      ...ports(async () => {}),
      upload: async (input) => ({ byteSize: nativeBody(input).size }),
    },
  );
  assert.ok(malformed.error instanceof TypeError);
  assert.equal(malformed.metadata.status, "failed");
  const adapterSource = readFileSync(
    resolve(__dirname, "../infrastructure/database/activityGpxService.ts"),
    "utf8",
  );
  assert.equal(
    adapterSource.includes("localGpxCache"),
    false,
    "activityGpxService must never fake upload success with an in-memory cache",
  );
  assert.match(adapterSource, /storage\/object-not-found/);

  assert.throws(
    () => activityGpxStoragePath("user/other", "activity-1"),
    /usuario/,
  );
  console.log(
    "Activity GPX Storage: success, real error propagation, exists() guard, metadata transitions and owner path passed",
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
