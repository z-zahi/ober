import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

import { AppError } from '../../lib/errors';
import {
  canShowGoogleMap,
  directionsUrl,
  geocodeAddress,
  hasMapsKey,
  reverseGeocode,
  routeRegion,
  staticMapUrl,
} from '../google-maps';

const tahrir = { latitude: 30.0444, longitude: 31.2357 };
const fetchMock = jest.fn();

/** Makes the next request to Google answer with this JSON body. */
function googleAnswers(body: unknown, status = 200) {
  fetchMock.mockResolvedValue({ ok: status >= 200 && status < 300, status, json: async () => body });
}

/** Runs the lookup and returns the error it fails with. */
async function lookupError(): Promise<AppError> {
  return reverseGeocode(tahrir).then(
    () => {
      throw new Error('The lookup should have failed');
    },
    (error) => error
  );
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY = 'test-key';
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('reverseGeocode', () => {
  it('sends the coordinates and the key to the Google Geocoding API', async () => {
    googleAnswers({ status: 'OK', results: [{ formatted_address: 'Tahrir Square, Cairo, Egypt' }] });

    await reverseGeocode(tahrir);

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url.startsWith('https://maps.googleapis.com/maps/api/geocode/json?')).toBe(true);
    expect(url).toContain('latlng=30.0444,31.2357');
    expect(url).toContain('key=test-key');
  });

  it('returns the first address Google gives', async () => {
    googleAnswers({
      status: 'OK',
      results: [{ formatted_address: 'Tahrir Square, Cairo, Egypt' }, { formatted_address: 'Cairo, Egypt' }],
    });

    expect(await reverseGeocode(tahrir)).toBe('Tahrir Square, Cairo, Egypt');
  });

  it('does not call Google when the app has no API key', async () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

    const error = await lookupError();

    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe('maps/no-key');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['there is no address at that spot', { status: 'ZERO_RESULTS', results: [] }, 'maps/not-found'],
    ['Google answers OK with an empty list', { status: 'OK', results: [] }, 'maps/not-found'],
    ['the key is rejected', { status: 'REQUEST_DENIED', error_message: 'API key invalid' }, 'maps/denied'],
    ['the daily quota is used up', { status: 'OVER_QUERY_LIMIT' }, 'maps/unavailable'],
  ])('fails with a rider-friendly message when %s', async (_case, body, code) => {
    googleAnswers(body);

    const error = await lookupError();

    expect(error.code).toBe(code);
    expect(error.message).not.toMatch(/REQUEST_DENIED|ZERO_RESULTS|OVER_QUERY_LIMIT|API key/);
    expect(error.message.length).toBeGreaterThan(20);
  });

  it("writes Google's own reason to the log when it refuses the key, so the developer can fix the project", async () => {
    googleAnswers({ status: 'REQUEST_DENIED', error_message: 'You must enable Billing on the Google Cloud Project' });

    await lookupError();

    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining('Google Maps refused'),
      'You must enable Billing on the Google Cloud Project'
    );
  });

  it('reports a connection problem when the phone is offline', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    const error = await lookupError();

    expect(error.code).toBe('maps/network');
    expect(error.message).toMatch(/internet connection/);
  });

  it('reports that Google is not responding on a server error', async () => {
    googleAnswers({}, 503);
    expect((await lookupError()).code).toBe('maps/unavailable');
  });

  it('gives up when Google takes longer than ten seconds', async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(
      (_url: string, options: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener('abort', () => reject(new Error('Aborted')));
        })
    );

    const pending = lookupError();
    await jest.advanceTimersByTimeAsync(10_000);

    expect((await pending).code).toBe('maps/network');
  });
});

describe('geocodeAddress', () => {
  /** Runs the address lookup and returns the error it fails with. */
  async function addressError(address: string): Promise<AppError> {
    return geocodeAddress(address).then(
      () => {
        throw new Error('The lookup should have failed');
      },
      (error) => error
    );
  }

  it('sends the address, Egypt as the region and the key to the Google Geocoding API', async () => {
    googleAnswers({ status: 'OK', results: [{ geometry: { location: { lat: 30.07, lng: 31.02 } } }] });

    await geocodeAddress('Smart Village');

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url.startsWith('https://maps.googleapis.com/maps/api/geocode/json?')).toBe(true);
    expect(url).toContain('address=Smart%20Village');
    expect(url).toContain('region=eg');
    expect(url).toContain('key=test-key');
  });

  it('returns where Google places the address', async () => {
    googleAnswers({
      status: 'OK',
      results: [
        { geometry: { location: { lat: 30.0444, lng: 31.2357 } } },
        { geometry: { location: { lat: 1, lng: 1 } } },
      ],
    });

    expect(await geocodeAddress('Tahrir Square')).toEqual({ latitude: 30.0444, longitude: 31.2357 });
  });

  it('does not call Google when the app has no API key', async () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

    expect((await addressError('Smart Village')).code).toBe('maps/no-key');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['Google does not know the address', { status: 'ZERO_RESULTS', results: [] }, 'maps/not-found'],
    ['the result has no position', { status: 'OK', results: [{ formatted_address: 'Somewhere' }] }, 'maps/not-found'],
    ['the key is rejected', { status: 'REQUEST_DENIED', error_message: 'Billing' }, 'maps/denied'],
  ])('fails with %s', async (_case, body, code) => {
    googleAnswers(body);
    expect((await addressError('Smart Village')).code).toBe(code);
  });
});

describe('canShowGoogleMap', () => {
  function runIn(os: 'ios' | 'android', environment: ExecutionEnvironment) {
    jest.replaceProperty(Platform, 'OS', os);
    jest.replaceProperty(Constants, 'executionEnvironment', environment);
  }

  it('is true in a development or release build made with the key', () => {
    runIn('ios', ExecutionEnvironment.Bare);
    expect(canShowGoogleMap()).toBe(true);
  });

  it('is false in Expo Go on iOS, which does not contain the Google Maps SDK', () => {
    runIn('ios', ExecutionEnvironment.StoreClient);
    expect(canShowGoogleMap()).toBe(false);
  });

  it('is true in Expo Go on Android, which draws Google Maps', () => {
    runIn('android', ExecutionEnvironment.StoreClient);
    expect(canShowGoogleMap()).toBe(true);
  });

  it('is false without a key', () => {
    runIn('ios', ExecutionEnvironment.Bare);
    delete process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
    expect(canShowGoogleMap()).toBe(false);
  });
});

describe('routeRegion', () => {
  const madinaty = { latitude: 30.1, longitude: 31.6 };
  const airport = { latitude: 30.1, longitude: 31.4 };

  it('centres the map between the pickup and the destination', () => {
    const region = routeRegion(madinaty, airport);

    expect(region.latitude).toBeCloseTo(30.1);
    expect(region.longitude).toBeCloseTo(31.5);
  });

  it('leaves room around both markers', () => {
    const region = routeRegion(madinaty, airport);

    expect(region.longitudeDelta).toBeGreaterThan(0.2);
    expect(region.latitudeDelta).toBeGreaterThan(0);
  });

  it('still shows the streets around the pickup when both places are the same spot', () => {
    const region = routeRegion(madinaty, madinaty);

    expect(region.latitudeDelta).toBeGreaterThanOrEqual(0.01);
    expect(region.longitudeDelta).toBeGreaterThanOrEqual(0.01);
  });
});

describe('staticMapUrl', () => {
  it('builds a Maps Static API image with a marker on the pickup and on the destination', () => {
    const url = staticMapUrl('Madinaty Gate 1', 'Cairo Airport, Terminal 3')!;

    expect(url.startsWith('https://maps.googleapis.com/maps/api/staticmap?')).toBe(true);
    expect(url).toContain(`markers=${encodeURIComponent('color:green|label:A|Madinaty Gate 1')}`);
    expect(url).toContain(`markers=${encodeURIComponent('color:red|label:B|Cairo Airport, Terminal 3')}`);
    expect(url).toContain('key=test-key');
  });

  it('gives no image when the app has no API key', () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

    expect(hasMapsKey()).toBe(false);
    expect(staticMapUrl('Madinaty Gate 1', 'Cairo Airport')).toBeNull();
  });
});

describe('directionsUrl', () => {
  it('builds a Google Maps directions link that needs no API key', () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

    expect(directionsUrl('Madinaty Gate 1', 'BUE & El Sherouk')).toBe(
      'https://www.google.com/maps/dir/?api=1&origin=Madinaty%20Gate%201&destination=BUE%20%26%20El%20Sherouk&travelmode=driving'
    );
  });
});
