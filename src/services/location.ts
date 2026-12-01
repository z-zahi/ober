import * as Location from 'expo-location';

import { AppError } from '../lib/errors';
import type { Coordinates } from './google-maps';

/**
 * Device feature: reads where the phone is with expo-location (GPS, Wi-Fi and cell towers).
 * Fails with a message for the rider when location is switched off, refused or cannot be read.
 */
export async function getCurrentCoordinates(): Promise<Coordinates> {
  try {
    if (!(await Location.hasServicesEnabledAsync())) {
      throw new AppError(
        'location/disabled',
        'Location is switched off on this phone. Turn it on in Settings, or type your pickup address.'
      );
    }

    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      throw new AppError(
        'location/denied',
        'Ober needs the location permission to find your pickup. Allow it in Settings, or type the address.'
      );
    }

    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { latitude: position.coords.latitude, longitude: position.coords.longitude };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      'location/unavailable',
      'We could not find your position. Move somewhere with a clearer signal, or type your pickup address.',
      error
    );
  }
}
