import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { prepareOfflineShell } from "./web-offline.mjs";

const origin = "https://trekkin.example.test";
const js = "/_expo/static/js/web/";
const entry = js + "index-" + "a".repeat(32) + ".js";
const chunk = js + "chunk-" + "b".repeat(32) + ".js";

test("export follows Metro chunks only, is repeatable and changes version with content", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "trekkin-export-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, js), { recursive: true });
  await writeFile(join(dir, "index.html"), `<html lang="en"><head></head><body><script src="${entry}" defer></script></body></html>`);
  await writeFile(join(dir, entry), JSON.stringify([chunk, "/profile", "/photo.jpg", "/map.pmtiles"]));
  await writeFile(join(dir, chunk), "/* lazy */");
  const shell = await prepareOfflineShell(dir);
  const urls = shell.files.map(([url]) => url);
  assert.match(urls[1], /^\/trekkin-register-[0-9a-f]+\.js$/);
  assert.deepEqual(urls, ["/index.html", urls[1], entry, chunk, "/manifest.webmanifest", "/trekkin-icon.png"]);
  const manifest = JSON.parse(await readFile(join(dir, "manifest.webmanifest"), "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.icons[0].src, "/trekkin-icon.png");
  const index = await readFile(join(dir, "index.html"), "utf8");
  assert.match(index, /<html lang="es-BO">/);
  assert.match(index, /rel="apple-touch-icon"/);
  assert.ok(shell.files.every(([, value]) => /^sha256-.+/.test(value)));
  assert.deepEqual(await prepareOfflineShell(dir), shell);

  const handlers = {};
  const self = { location: { origin }, addEventListener: (name, fn) => { handlers[name] = fn; } };
  const caches = { open: async () => ({ match: async (path) => path }) };
  const fetch = async () => { throw new Error("offline"); };
  runInNewContext(await readFile(join(dir, "trekkin-shell-sw.js"), "utf8"), { self, URL, caches, fetch });
  const lookup = (path, options = {}) => {
    let response;
    const request = {
      url: new URL(path, origin).href, method: "GET", headers: new Headers(), mode: "navigate", ...options,
    };
    handlers.fetch({ request, respondWith: (task) => { response = task; } });
    return response;
  };
  assert.equal(await lookup("/"), "/index.html");
  assert.equal(await lookup(chunk, { destination: "script" }), chunk);
  assert.equal(await lookup("/trekkin-icon.png", { destination: "image" }), "/trekkin-icon.png");
  assert.equal(await lookup("/manifest.webmanifest", { destination: "manifest" }), "/manifest.webmanifest");
  assert.equal(lookup("/index.html", { destination: "script", mode: "cors" }), undefined);
  assert.equal(lookup("/trekkin-icon.png", { destination: "script" }), undefined);
  for (const path of ["/api", "/index.html?account=1", "/photo.jpg", "/map.pmtiles", "https://tiles.example.test/"]) {
    assert.equal(lookup(path), undefined);
  }
  assert.equal(lookup("/", { method: "POST" }), undefined);
  assert.equal(lookup("/", { headers: new Headers({ authorization: "test" }) }), undefined);
  await writeFile(join(dir, chunk), "/* release two */");
  assert.notEqual((await prepareOfflineShell(dir)).version, shell.version);
});

test("registration respects existing service workers", async () => {
  const script = await readFile(new URL("./web/register.js", import.meta.url), "utf8");
  const calls = [];
  const registrations = [{ waiting: { scriptURL: origin + "/hosting-worker.js" } }];
  const navigator = { serviceWorker: {
    getRegistrations: async () => registrations,
    register: async (url) => calls.push(url),
  } };
  const run = () => runInNewContext(script, { URL, navigator, location: { origin }, window: { isSecureContext: true } });
  await run();
  assert.equal(calls.length, 0);
  registrations.pop();
  await run();
  assert.deepEqual(calls, [origin + "/trekkin-shell-sw.js"]);
});
