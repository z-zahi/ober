import { useEffect, useState } from 'react';
import { Alert, Image, Linking, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';

import {
  canShowGoogleMap,
  type Coordinates,
  directionsUrl,
  geocodeAddress,
  routeRegion,
  staticMapUrl,
} from '../services/google-maps';
import { Button } from './Button';

type Route = { status: 'loading' } | { status: 'ready'; from: Coordinates; to: Coordinates } | { status: 'failed' };

/**
 * Google Maps for one trip, and a button that opens the driving route in Google Maps through a Maps URL.
 * - In a build with the Google Maps SDK, an interactive Google map with marker A on the pickup and B on
 *   the destination, placed with the Geocoding API.
 * - In Expo Go on iOS, or when Google cannot place the addresses, a Maps Static API image instead.
 * - Without an API key, or when the image cannot load either, only the button.
 */
export function RouteMap({ pickup, destination }: { pickup: string; destination: string }) {
  const interactive = canShowGoogleMap();
  const route = useRoute(pickup, destination, interactive);

  async function openInGoogleMaps() {
    try {
      await Linking.openURL(directionsUrl(pickup, destination));
    } catch (error) {
      console.warn('[ober] could not open Google Maps', error);
      Alert.alert('Could not open Google Maps', 'Check that Google Maps or a browser is installed, then try again.');
    }
  }

  let map = <MapImage pickup={pickup} destination={destination} />;
  if (interactive && route.status === 'loading') {
    map = <View accessibilityLabel="Loading the map" className="mb-3 h-[220px] w-full rounded-card bg-surface" />;
  } else if (interactive && route.status === 'ready') {
    map = <GoogleMap pickup={pickup} destination={destination} from={route.from} to={route.to} />;
  }

  return (
    <View className="mb-6">
      {map}
      <Button title="Open Route in Google Maps" variant="outline" onPress={openInGoogleMaps} />
    </View>
  );
}

/** Places the pickup and the destination with the Geocoding API, once per trip. */
function useRoute(pickup: string, destination: string, enabled: boolean): Route {
  const trip = `${pickup}\n${destination}`;
  // The answer remembers which trip it is for, so a different trip shows as loading until its own answer.
  const [answer, setAnswer] = useState<{ trip: string; route: Route }>();

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    Promise.all([geocodeAddress(pickup), geocodeAddress(destination)]).then(
      ([from, to]) => current && setAnswer({ trip, route: { status: 'ready', from, to } }),
      (error) => {
        console.warn('[ober] could not place the trip on the Google map; showing the map image instead', error);
        if (current) setAnswer({ trip, route: { status: 'failed' } });
      }
    );
    return () => {
      current = false;
    };
  }, [pickup, destination, trip, enabled]);

  return answer?.trip === trip ? answer.route : { status: 'loading' };
}

function GoogleMap(props: { pickup: string; destination: string; from: Coordinates; to: Coordinates }) {
  return (
    <View className="mb-3 h-[220px] w-full overflow-hidden rounded-card bg-surface">
      <MapView
        provider={PROVIDER_GOOGLE}
        accessibilityLabel="Google map of the route"
        initialRegion={routeRegion(props.from, props.to)}
        style={{ flex: 1 }}
        toolbarEnabled={false}
      >
        <Marker coordinate={props.from} title="A · Pickup" description={props.pickup} pinColor="green" />
        <Marker coordinate={props.to} title="B · Destination" description={props.destination} pinColor="red" />
      </MapView>
    </View>
  );
}

/** Maps Static API image; left out without a key or when it cannot load. */
function MapImage({ pickup, destination }: { pickup: string; destination: string }) {
  const [imageFailed, setImageFailed] = useState(false);
  const mapUrl = staticMapUrl(pickup, destination);
  if (!mapUrl || imageFailed) return null;

  return (
    <Image
      accessibilityLabel="Map with the pickup and the destination"
      source={{ uri: mapUrl }}
      onError={() => {
        console.warn('[ober] the Google map image did not load; check that Maps Static API is enabled for the key');
        setImageFailed(true);
      }}
      className="mb-3 h-[170px] w-full rounded-card bg-surface"
    />
  );
}
