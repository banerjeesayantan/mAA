import type { ExpoConfig } from 'expo/config';

// TEMPORARY identifiers. The Android package is permanent once published to Google Play:
// replace `com.example.familymemory` before any store upload (see WORKLOG.md).
const ANDROID_PACKAGE = 'com.example.familymemory';

const config: ExpoConfig = {
  name: 'Family Memory Companion',
  slug: 'family-memory-companion',
  scheme: 'familymemory',
  version: '0.1.0',
  orientation: 'portrait',
  android: {
    package: ANDROID_PACKAGE,
    // Session files must never be copied into device/cloud backups.
    allowBackup: false,
    // Camera and microphone must never be requested silently (MASTER_RULES 5).
    // Expo's defaults can add these; block them until the user-initiated feature phases.
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.CAMERA',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
  },
  plugins: ['expo-router', 'expo-secure-store'],
  experiments: { typedRoutes: true },
  // NOTE: do not add secrets to `extra`; it ships inside the app.
};

export default config;
