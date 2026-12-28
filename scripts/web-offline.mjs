/** Run after expo export --platform web. Targets Expo's static single-page root. */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appManifest = {
  id: "/", name: "Trekking Bolivia Pro", short_name: "Trekkin", lang: "es-BO",
  start_url: "/", scope: "/", display: "standalone",
  theme_color: "#0F1412", background_color: "#0F1412",
  icons: [{ src: "/trekkin-icon.png", sizes: "1024x1024", type: "image/png" }],
};
const appHead = `<!-- trekkin-app -->
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/trekkin-icon.png">
<meta name="apple-mobile-web-app-title" content="${appManifest.short_name}">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="theme-color" content="${appManifest.theme_color}">
<!-- /trekkin-app -->`;

const hash = (contents) => createHash("sha256").update(contents);

export async function prepareOfflineShell(directory) {
  const index = join(directory, "index.html");
  const [html, register, worker] = await Promise.all([
    readFile(index, "utf8"),
    readFile(new URL("./web/register.js", import.meta.url), "utf8"),
    readFile(new URL("./web/worker.js", import.meta.url), "utf8"),
  ]);
  const loader = `/trekkin-register-${hash(register).digest("hex").slice(0, 16)}.js`;
  const markup = html
    .replace(/<html lang="[^"]*">/, '<html lang="es-BO">')
    .replace(/<!-- trekkin-app -->[\s\S]*?<!-- \/trekkin-app -->/g, "")
    .replace("</head>", appHead + "</head>")
    .replace(/<script src="\/trekkin-register-[a-f0-9]+\.js" defer><\/script>/g, "")
    .replace("</body>", `<script src="${loader}" defer></script></body>`);
  const files = new Map([["/index.html", markup], [loader, register]]);
  // Follow Metro entry points and their lazy chunks (JS and CSS). Ignore stale files left in
  // dist, unrelated scripts, assets, map packs and any content with query strings.
  const paths = /["'](\/_expo\/static\/(?:js\/web|css)\/[\w.-]+-[a-f0-9]{32}\.(?:js|css))["']/g;
  for (const contents of files.values()) {
    for (const [, url] of contents.matchAll(paths)) {
      if (!files.has(url)) files.set(url, await readFile(join(directory, url), "utf8"));
    }
  }
  if (!markup.includes(appHead) || !markup.includes(loader) || files.size <= 2) {
    throw new Error("La exportación no incluye una página estática y los scripts de Expo para web.");
  }

  // Only these two local, build-owned assets are part of the offline shell.
  const icon = await readFile(new URL("../assets/icon.png", import.meta.url));
  for (const [path, data] of [["/manifest.webmanifest", JSON.stringify(appManifest)], ["/trekkin-icon.png", icon]]) {
    files.set(path, data);
    await writeFile(join(directory, path), data);
  }
  const integrity = [...files].map(([url, source]) => [url, "sha256-" + hash(source).digest("base64")]);
  const version = hash(JSON.stringify(integrity) + worker).digest("hex").slice(0, 20);
  const manifest = { version, files: integrity };
  await writeFile(join(directory, loader), register);
  await writeFile(join(directory, "trekkin-shell-sw.js"), `const SHELL = ${JSON.stringify(manifest)};\n${worker}`);
  await writeFile(index, markup);
  return manifest;
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await prepareOfflineShell(resolve(process.argv[2] ?? "dist"));
  console.log(`Inicio web sin conexión · ${result.version} · ${result.files.length} archivos`);
}
