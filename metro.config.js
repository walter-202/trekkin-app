const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

config.resolver.assetExts.push("pmtiles");
config.transformer.babelTransformerPath = require.resolve("./src/infrastructure/map/metroMapTransformer.cjs");

module.exports = config;
