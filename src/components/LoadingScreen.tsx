import { ActivityIndicator, View } from 'react-native';

/** Shown while the database opens and the saved session is read. */
export function LoadingScreen() {
  return (
    <View accessibilityLabel="Loading" className="flex-1 items-center justify-center bg-white">
      <ActivityIndicator color="#000" />
    </View>
  );
}
