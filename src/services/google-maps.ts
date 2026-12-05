import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

import { AppError } from '../lib/errors';

/**
 * Google Maps Platform, used in four ways:
 *  - Geocoding API: turns the phone's coordinates into a street address, and a trip's addresses into
 *    coordinates for the map markers (needs the API key).
 *  - Maps SDK for iOS and Android (through react-native-maps): the interactive map on Trip Details.
 *  - Maps Static API: a map image with the pickup and destination marked, shown where the interactive
 *    map cannot be (needs the API key).
 *  - Maps URLs: a link that opens the route in Google Maps (no key needed).
 * The key comes from EXPO_PUBLIC_GOOGLE_MAPS_API_KEY in .env; see .env.example.
 */
export type Coordinates = { latitude: number; longitude: number };

const GEOCODE_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
const STATIC_MAP_URL = 'https://maps.googleapis.com/maps/api/staticmap';
const DIRECTIONS_URL = 'https://www.google.com/maps/dir/';
const TIMEOUT_MS = 10_000;

const MESSAGES = {
  'maps/no-key': 'Address lookup is not set up in this build. Please type the address instead.',
  'maps/network': 'Could not reach Google Maps. Check your internet connection and try again.',
  'maps/denied': 'Google Maps did not accept the request. Please type the address instead.',
  'maps/not-found': 'Google Maps has no address for this spot. Please type it in instead.',
  'maps/unavailable': 'Google Maps is not responding right now. Please try again in a moment.',
};

type MapsErrorCode = keyof typeof MESSAGES;

function mapsError(code: MapsErrorCode, detail?: unknown): AppError {
  return new AppError(code, MESSAGES[code], detail);
}

type GeocodeResult = {
  formatted_address?: string;
  geometry?: { location?: { lat?: number; lng?: number } };
};

type GeocodeResponse = {
  status?: string;
  error_message?: string;
  results?: GeocodeResult[];
};

function apiKey(): string {
  return process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';
}

export function hasMapsKey(): boolean {
  return apiKey().length > 0;
}

/** Google Geocoding API (reverse geocoding): the street address at these coordinates. */
export async function reverseGeocode({ latitude, longitude }: Coordinates): Promise<string> {
  if (!hasMapsKey()) throw mapsError('maps/no-key');

  const url = `${GEOCODE_URL}?latlng=${latitude},${longitude}&language=en&key=${encodeURIComponent(apiKey())}`;
  const address = firstResult(await getJson(url)).formatted_address;
  if (!address) throw mapsError('maps/not-found');
  return address;
}

/**
 * Google Geocoding API (forward geocoding): where an address is, so it can be marked on the map.
 * Results are biased to Egypt, where the app's riders are.
 */
export async function geocodeAddress(address: string): Promise<Coordinates> {
  if (!hasMapsKey()) throw mapsError('maps/no-key');

  const query = `address=${encodeURIComponent(address)}&region=eg&language=en`;
  const location = firstResult(await getJson(`${GEOCODE_URL}?${query}&key=${encodeURIComponent(apiKey())}`))
    .geometry?.location;
  if (typeof location?.lat !== 'number' || typeof location.lng !== 'number') throw mapsError('maps/not-found');
  return { latitude: location.lat, longitude: location.lng };
}

/** The first result of a Geocoding answer, or the error that matches Google's status. */
function firstResult(body: GeocodeResponse): GeocodeResult {
  if (body.status === 'REQUEST_DENIED') {
    // Google says why in error_message, for example that billing or the API is not enabled for the key.
    console.warn('[ober] Google Maps refused the request:', body.error_message);
    throw mapsError('maps/denied', body.error_message);
  }
  if (body.status === 'ZERO_RESULTS') throw mapsError('maps/not-found');
  if (body.status !== 'OK') throw mapsError('maps/unavailable', body.status);

  const result = body.results?.[0];
  if (!result) throw mapsError('maps/not-found');
  return result;
}

/**
 * Whether this build can draw the interactive Google map. The Google Maps SDK is built into the app
 * when the key is set at build time (see app.config.ts). Expo Go on iOS does not contain it, so there
 * the trip shows the Maps Static API image instead; Expo Go on Android draws Google Maps itself.
 */
export function canShowGoogleMap(): boolean {
  if (!hasMapsKey()) return false;
  return Platform.OS === 'android' || Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
}

/** Fetches JSON from Google, giving up after ten seconds so the screen never waits forever. */
async function getJson(url: string): Promise<GeocodeResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw mapsError('maps/unavailable', `HTTP ${response.status}`);
    return (await response.json()) as GeocodeResponse;
  } catch (error) {
    if (error instanceof AppError) throw error;
    // fetch rejects when there is no connection, and when the timer above aborts it.
    throw mapsError('maps/network', error);
  } finally {
    clearTimeout(timer);
  }
}

export type MapRegion = Coordinates & { latitudeDelta: number; longitudeDelta: number };

const MIN_DELTA = 0.01; // about one kilometre, so a short trip still shows its streets
const MARGIN = 1.6; // the span of the two markers plus room around them

/** The part of the map that shows both the pickup and the destination with some room around them. */
export function routeRegion(from: Coordinates, to: Coordinates): MapRegion {
  return {
    latitude: (from.latitude + to.latitude) / 2,
    longitude: (from.longitude + to.longitude) / 2,
    latitudeDelta: Math.max(Math.abs(from.latitude - to.latitude) * MARGIN, MIN_DELTA),
    longitudeDelta: Math.max(Math.abs(from.longitude - to.longitude) * MARGIN, MIN_DELTA),
  };
}

/**
 * Maps Static API: the URL of a map image with marker A on the pickup and marker B on the destination.
 * Google places the markers from the address text. Returns null when the app has no API key.
 */
export function staticMapUrl(pickup: string, destination: string): string | null {
  if (!hasMapsKey()) return null;
  const marker = (style: string, address: string) => `markers=${encodeURIComponent(`${style}|${address}`)}`;
  return [
    `${STATIC_MAP_URL}?size=640x320&scale=2`,
    marker('color:green|label:A', pickup),
    marker('color:red|label:B', destination),
    `key=${encodeURIComponent(apiKey())}`,
  ].join('&');
}

/** Maps URLs: a link that opens driving directions in the Google Maps app, or in the browser without it. */
export function directionsUrl(pickup: string, destination: string): string {
  const origin = encodeURIComponent(pickup);
  return `${DIRECTIONS_URL}?api=1&origin=${origin}&destination=${encodeURIComponent(destination)}&travelmode=driving`;
}
