import type { ConfigContext, ExpoConfig } from 'expo/config';

// Everything else is in app.json. This file adds the react-native-maps plugin with the Google Maps key
// from .env (EXPO_PUBLIC_GOOGLE_MAPS_API_KEY), which is not committed; app.json cannot read .env.
// The plugin builds the Google Maps SDK into the iOS app only when the key is set, so a development
// build has to be made again after the key is added: `npx expo run:ios`.
export default ({ config }: ConfigContext): ExpoConfig => {
  const key = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || undefined;

  return {
    ...config,
    name: config.name ?? 'ober',
    slug: config.slug ?? 'ober',
    plugins: [
      ...(config.plugins ?? []),
      ['react-native-maps', { iosGoogleMapsApiKey: key, androidGoogleMapsApiKey: key }],
    ],
  };
};
