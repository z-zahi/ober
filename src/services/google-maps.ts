import { AppError } from '../lib/errors';

/**
 * Google Maps Platform, used in three ways:
 *  - Geocoding API: turns the phone's coordinates into a street address (needs the API key).
 *  - Maps Static API: a map image with the pickup and destination marked (needs the API key).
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

type GeocodeResponse = {
  status?: string;
  error_message?: string;
  results?: { formatted_address?: string }[];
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
  const body = await getJson(url);

  if (body.status === 'REQUEST_DENIED') {
    // Google says why in error_message, for example that billing or the API is not enabled for the key.
    console.warn('[ober] Google Maps refused the request:', body.error_message);
    throw mapsError('maps/denied', body.error_message);
  }
  if (body.status === 'ZERO_RESULTS') throw mapsError('maps/not-found');
  if (body.status !== 'OK') throw mapsError('maps/unavailable', body.status);

  const address = body.results?.[0]?.formatted_address;
  if (!address) throw mapsError('maps/not-found');
  return address;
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
