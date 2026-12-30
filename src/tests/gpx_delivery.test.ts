import { ShareGpxFileUseCase } from '../core/application/share';
import { ImportTrackFileUseCase } from '../core/application/plan/ImportTrackFile.usecase';
import { watchIncomingGpx, type IncomingGpx } from '../infrastructure/share/incomingGpx';
import { buildGPX11 } from '../core/domain/trackFormats';

function assert(condition: any, message = 'Assertion failed'): asserts condition {
  if (!condition) throw new Error(message);
}
assert.ok = (condition: any, message?: string) => assert(condition, message);
assert.equal = (actual: any, expected: any) => assert(actual === expected, `Expected ${actual} === ${expected}`);
assert.deepEqual = (actual: any, expected: any) =>
  assert(JSON.stringify(actual) === JSON.stringify(expected), `Expected deep equality`);
assert.rejects = async (promise: Promise<any>, expectedRegex?: RegExp) => {
  try {
    await promise;
    throw new Error('Expected promise to reject');
  } catch (err: any) {
    if (err.message === 'Expected promise to reject') throw err;
    if (expectedRegex) {
      assert(expectedRegex.test(err.message), `Expected ${err.message} to match ${expectedRegex}`);
    }
  }
};

async function receiveGpx() {
  let id: string | null = 'cold';
  const offers: IncomingGpx[] = [];
  const reads: string[] = [];
  const discarded: string[] = [];
  let notify: () => void = () => {};
  const receiver = {
    pending: () => id,
    discard: (key: string) => {
      assert.equal(key, id);
      discarded.push(key);
      id = null;
    },
    read: async (key: string) => {
      assert.equal(key, id);
      reads.push(key);
      id = null;
      return buildGPX11({ createdAt: 0, name: 'Prueba', points: [
        { lat: -16, lng: -68, timestamp: 0 }, { lat: -16.1, lng: -68.1, timestamp: 1 },
      ] });
    },
    addListener: (_event: 'onGpx', handler: () => void) => {
      notify = handler;
      return { remove: () => { notify = () => {}; } };
    },
  };
  const offer = (value: IncomingGpx | null) => { if (value) offers.push(value); };
  const stop = watchIncomingGpx('ana', offer, () => assert(false), receiver);
  notify();
  assert.equal(offers.length, 1);
  assert.equal(await offers[0].readFor('luis'), null);
  offers[0].discard();
  assert.equal(await offers[0].readFor('ana'), null);
  assert.equal(reads.length, 0);
  id = 'first';
  notify();
  id = 'second';
  notify();
  assert.equal(await offers[1].readFor('ana'), null);
  assert.equal(reads.length, 0);
  const fileContent = await offers[2].readFor('ana');
  assert(fileContent);
  assert.equal(ImportTrackFileUseCase({ fileExtension: 'gpx', fileContent }).waypoints.length, 2);
  assert.equal(await offers[2].readFor('ana'), null);
  id = 'during-logout';
  notify();
  const inFlight = offers[3].readFor('ana');
  stop?.();
  assert.equal(await inFlight, null);
  assert.deepEqual(reads, ['second', 'during-logout']);
  id = 'pending-at-logout';
  watchIncomingGpx('ana', offer, () => assert(false), receiver)?.();
  assert.equal(await offers[4].readFor('ana'), null);
  const stopBeforeEvent = watchIncomingGpx('ana', offer, () => assert(false), receiver);
  id = 'queued-at-logout';
  stopBeforeEvent?.();
  id = 'guest';
  let guests = 0;
  watchIncomingGpx(undefined, offer, () => guests++, receiver)?.();
  assert.equal(guests, 1);
  assert.equal(offers.length, 5);
  assert.deepEqual(discarded, ['cold', 'pending-at-logout', 'queued-at-logout', 'guest']);
}

async function main() {
  await receiveGpx();
  const calls: unknown[] = [];
  const file = { fileName: 'trekkin_test.gpx', content: '<gpx/>', mimeType: 'application/gpx+xml' };
  const ports = {
    isAvailable: async () => true,
    writeFile: async (name: string, content: string) => {
      calls.push([name, content]);
      return `file:///exports/${name}`;
    },
    shareFile: async (uri: string, mimeType: string) => { calls.push([uri, mimeType]); },
  };
  await ShareGpxFileUseCase(file, ports);
  assert.deepEqual(calls, [
    ['trekkin_test.gpx', '<gpx/>'],
    ['file:///exports/trekkin_test.gpx', 'application/gpx+xml'],
  ]);
  calls.length = 0;
  await assert.rejects(ShareGpxFileUseCase(file, { ...ports, isAvailable: async () => false }));
  assert.equal(calls.length, 0);
  await assert.rejects(ShareGpxFileUseCase(file, {
    ...ports, writeFile: async () => { throw new Error('Disk full'); },
  }), /Disk full/);
  assert.equal(calls.length, 0);
  const xml = buildGPX11({ createdAt: 1000, name: 'A & B', points: [{ lat: 0, lng: 0, timestamp: 0 }],
    waypoints: [{ lat: 1, lng: 1, name: 'Summit', altitude: 123 }] });
  assert.ok(xml.includes('A &amp; B'));
  assert.ok(xml.includes('<time>1970-01-01T00:00:01.000Z</time>'));
  assert.ok(xml.includes('<time>1970-01-01T00:00:00.000Z</time>'));
  const waypoint = xml.slice(xml.indexOf('<wpt'), xml.indexOf('</wpt>'));
  assert.ok(waypoint.indexOf('<ele>') < waypoint.indexOf('<name>'));
  console.log('GPX delivery and incoming Android GPX session checks passed');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
