const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

// expo-dev-client appends its scheme to every VIEW filter. Keep development
// links on the app's normal filter, separate from the provider-only GPX filter.
module.exports = (config) => withAndroidManifest(config, (config) => {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(config.modResults);
  for (const filter of activity['intent-filter'] ?? []) {
    const gpx = filter.data?.find(({ $ }) =>
      $['android:scheme'] === 'content' && $['android:mimeType'] === 'application/gpx+xml');
    if (gpx) filter.data = [gpx];
  }
  return config;
});
