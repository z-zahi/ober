import { createElement } from 'react';
import { View } from 'react-native';

// The interactive Google map is drawn natively, which Jest cannot do. These stand-ins render a plain View
// that keeps its props, so tests can read the provider, the region and each marker.
function stub(testID: string) {
  return function NativeMapStandIn(props: Record<string, unknown>) {
    return createElement(View, { testID, ...props });
  };
}

export default stub('google-map');
export const Marker = stub('map-marker');
export const PROVIDER_GOOGLE = 'google';
