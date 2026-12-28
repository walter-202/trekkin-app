import type { LiveActivity } from "../../core/domain/activity";
import type { GpsPosition, LocationAccuracyOptions, LocationWatch } from "./locationService";

type Session = Pick<LiveActivity, "id" | "userId">;
type QueuedFix = GpsPosition & { id: number };
type Events = {
  onGpsFix: GpsPosition & { watchId: number };
  onGpsError: { watchId: number };
  onGpsQueue: void;
  onGpsServiceError: void;
};

interface SystemGps {
  needsSystemGps(): boolean;
  getFix(): Promise<GpsPosition | null>;
  watch(id: number, interval: number, distance: number): Promise<void>;
  unwatch(id: number): Promise<void>;
  startRecording(key: string, interval: number, distance: number): Promise<boolean>;
  stopRecording(): Promise<void>;
  pending(key: string): Promise<QueuedFix[]>;
  acknowledge(key: string, through: number): Promise<number>;
  addListener<K extends keyof Events>(name: K, handler: (event: Events[K]) => void): LocationWatch;
}

let provider: SystemGps | null | undefined;
let watchId = 0;

/** Only on Android builds without an enabled Google location provider. */
export function systemGps(): SystemGps | null {
  if (process.env.EXPO_OS !== "android") return null;
  if (provider === undefined) {
    const expo = require("expo") as typeof import("expo");
    const gps = expo.requireOptionalNativeModule<SystemGps>("TrekkinGps");
    provider = gps?.needsSystemGps() ? gps : null;
  }
  return provider;
}

export const sessionKey = ({ userId, id }: Session) => JSON.stringify([userId, id]);

export async function watchSystemGps(
  gps: SystemGps,
  options: LocationAccuracyOptions | undefined,
  onUpdate: (value: GpsPosition) => void,
  onError?: () => void,
  onPending?: () => void,
  onServiceError?: () => void,
): Promise<LocationWatch> {
  const id = ++watchId;
  let active = true;
  const subscriptions = [
    gps.addListener("onGpsFix", (fix) => {
      if (active && id === fix.watchId) onUpdate(fix);
    }),
    gps.addListener("onGpsError", (event) => {
      if (active && id === event.watchId) onError?.();
    }),
    gps.addListener("onGpsQueue", () => { if (active) onPending?.(); }),
    gps.addListener("onGpsServiceError", () => { if (active) onServiceError?.(); }),
  ];
  const remove = () => {
    if (!active) return;
    active = false;
    subscriptions.forEach((sub) => sub.remove());
    void gps.unwatch(id).catch(() => {});
  };
  try {
    await gps.watch(id, options?.timeInterval ?? 3000, options?.distanceInterval ?? 8);
    return { remove };
  } catch (error) {
    remove();
    throw error;
  }
}

/** Called within the activity store's write queue. Never acknowledge a failed commit. */
export async function consumeSystemGps(
  live: LiveActivity | null,
  append: (point: GpsPosition) => Promise<void>,
): Promise<void> {
  if (live?.phase !== "in_progress") return;
  const gps = systemGps();
  if (!gps) return;
  const key = sessionKey(live);
  for (;;) {
    const rows = await gps.pending(key);
    if (!rows.length) return;
    const through = rows[rows.length - 1].id;
    for (const point of rows.sort((a, b) => a.timestamp - b.timestamp)) {
      await append(point);
    }
    await gps.acknowledge(key, through);
  }
}
