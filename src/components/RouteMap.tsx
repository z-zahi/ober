import { useState } from 'react';
import { Alert, Image, Linking, View } from 'react-native';

import { directionsUrl, staticMapUrl } from '../services/google-maps';
import { Button } from './Button';

/**
 * Google Maps for one trip: a Maps Static API image with the pickup (A) and destination (B) marked,
 * and a button that opens the driving route in Google Maps through a Maps URL.
 * Without an API key, or when the image cannot load, only the button is shown.
 */
export function RouteMap({ pickup, destination }: { pickup: string; destination: string }) {
  const [imageFailed, setImageFailed] = useState(false);
  const mapUrl = staticMapUrl(pickup, destination);

  async function openInGoogleMaps() {
    try {
      await Linking.openURL(directionsUrl(pickup, destination));
    } catch (error) {
      console.warn('[ober] could not open Google Maps', error);
      Alert.alert('Could not open Google Maps', 'Check that Google Maps or a browser is installed, then try again.');
    }
  }

  return (
    <View className="mb-6">
      {mapUrl && !imageFailed ? (
        <Image
          accessibilityLabel="Map with the pickup and the destination"
          source={{ uri: mapUrl }}
          onError={() => {
            console.warn('[ober] the Google map image did not load; check that Maps Static API is enabled for the key');
            setImageFailed(true);
          }}
          className="mb-3 h-[170px] w-full rounded-card bg-surface"
        />
      ) : null}
      <Button title="Open Route in Google Maps" variant="outline" onPress={openInGoogleMaps} />
    </View>
  );
}
