/**
 * Capacitor shell for App Store / Play Store wrapping.
 * After `npm run build`:
 *   npx cap add ios
 *   npx cap add android
 *   npx cap sync
 */
const config = {
  appId: 'com.drakesmydad.timbertitans',
  appName: 'Timber Titans',
  webDir: 'dist',
  bundledWebRuntime: false,
  ios: { contentInset: 'automatic' },
  android: { allowMixedContent: false },
};

export default config;
