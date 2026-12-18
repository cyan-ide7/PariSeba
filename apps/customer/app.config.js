const fs = require('node:fs');
const path = require('node:path');

module.exports = ({ config }) => {
  const localGoogleServices = path.resolve(__dirname, 'google-services.json');
  const googleServicesFile =
    process.env.GOOGLE_SERVICES_JSON ||
    (fs.existsSync(localGoogleServices) ? './google-services.json' : undefined);

  const existingPlugins = Array.isArray(config.plugins) ? config.plugins : [];
  const plugins = existingPlugins.includes('expo-notifications')
    ? [...existingPlugins]
    : [...existingPlugins, 'expo-notifications'];
  if (googleServicesFile && !plugins.includes('@react-native-firebase/app')) {
    plugins.push('@react-native-firebase/app');
  }

  const existingPermissions = Array.isArray(config.android?.permissions)
    ? config.android.permissions
    : [];
  const permissions = Array.from(
    new Set([
      ...existingPermissions,
      'POST_NOTIFICATIONS',
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
    ]),
  );

  const easProjectId = process.env.EXPO_EAS_PROJECT_ID || config.extra?.eas?.projectId;

  return {
    ...config,
    plugins,
    android: {
      ...config.android,
      permissions,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
    ...(easProjectId
      ? {
          extra: {
            ...config.extra,
            eas: {
              ...config.extra?.eas,
              projectId: easProjectId,
            },
          },
        }
      : {}),
  };
};
