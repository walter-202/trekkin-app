/**
 * MapLibre 6 ships ESM and a module worker. Embed the distributed files as
 * text in a single Metro module, so WebView and browsers need no CDN at boot.
 * Keep Metro's transformer for TS, minification and source maps everywhere.
 */
const fs = require("node:fs");
const path = require("node:path");
const upstream = require("@expo/metro-config/babel-transformer");

const assets = {
  module: ["maplibre-gl", "maplibre-gl.mjs"],
  worker: ["maplibre-gl", "maplibre-gl-worker.mjs"],
  css: ["maplibre-gl", "maplibre-gl.css"],
  pmtiles: ["pmtiles", "pmtiles.js"],
};
const version = Object.keys(assets).map(
  (key) => require(assets[key][0] + "/package.json").version,
);

function embedRuntime(src) {
  return src.replace(/"__mapAsset_(\w+)__"/g, (_, key) => {
    const [name, file] = assets[key];
    const base = path.dirname(require.resolve(name + "/package.json"));
    const text = fs.readFileSync(path.join(base, "dist", file), "utf8");
    return JSON.stringify(
      text.replace(/\/\/[#@] sourceMappingURL=[^\n]+/g, ""),
    );
  });
}

module.exports = {
  ...upstream,
  getCacheKey: () =>
    [upstream.getCacheKey(), ...version, embedRuntime.toString()].join(":"),
  transform(args) {
    if (args.filename.endsWith("localMapRuntime.ts")) {
      return upstream.transform({ ...args, src: embedRuntime(args.src) });
    }
    return upstream.transform(args);
  },
};
