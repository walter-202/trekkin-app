interface GpxReceiver {
  pending(): string | null;
  discard(id: string): void;
  read(id: string): Promise<string | null>;
  addListener(event: 'onGpx', handler: () => void): { remove(): void };
}

function androidReceiver(): GpxReceiver | null {
  if (process.env.EXPO_OS !== 'android') return null;
  const expo = require('expo') as typeof import('expo');
  return expo.requireOptionalNativeModule<GpxReceiver>('TrekkinGpx');
}

export interface IncomingGpx {
  ownerId: string;
  discard(): void;
  readFor(ownerId: string): Promise<string | null>;
}

/** One request per session. The URI never enters JS, persisted state or logs. */
export function watchIncomingGpx(
  uid: string | undefined,
  offer: (request: IncomingGpx | null) => void,
  onGuest: () => void,
  receiver = androidReceiver(),
) {
  if (!receiver) return;
  let active = true;
  let current: string | null = null;
  let latest: string | null = null;
  const receive = () => {
    if (!active) return;
    const id = receiver.pending();
    if (!id || latest === id) return;
    latest = id;
    if (!uid) {
      receiver.discard(id);
      onGuest();
      return;
    }
    current = id;
    const take = () => {
      if (!active || current !== id) return false;
      current = null;
      offer(null);
      return true;
    };
    offer({
      ownerId: uid,
      discard() {
        if (take()) receiver.discard(id);
      },
      async readFor(ownerId) {
        if (ownerId !== uid || !take()) return null;
        const contents = await receiver.read(id);
        return active && latest === id ? contents : null;
      },
    });
  };
  const listener = receiver.addListener('onGpx', receive);
  receive();
  return () => {
    active = false;
    listener.remove();
    // Cover events queued at logout, including a read still waiting on the native queue.
    const id = receiver.pending();
    if (id) receiver.discard(id);
  };
}
