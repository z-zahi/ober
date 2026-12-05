import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Location from 'expo-location';
import { act, fireEvent, renderRouter, screen, testRouter, waitFor } from 'expo-router/testing-library';
import { Alert, Linking } from 'react-native';

import { failNextRequest } from '../../__mocks__/@supabase/supabase-js';
import { demoAccount } from '../features/demo-data';
import { AppError } from '../lib/errors';
import { pickProfilePhoto } from '../services/profile-photo';

// The root layout imports the Tailwind stylesheet, which Metro compiles and Jest cannot parse.
jest.mock('../../global.css', () => ({}));
// Icons are decoration, and lucide ships ES modules that Jest does not load.
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
// The native date picker only opens when the rider taps Date or Time; these flows keep the default time.
jest.mock('@react-native-community/datetimepicker', () => () => null);
// The GPS, the camera and the photo library only exist on a device; each test decides what they answer.
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  hasServicesEnabledAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));
jest.mock('../services/profile-photo', () => ({
  pickProfilePhoto: jest.fn(),
  deleteProfilePhoto: jest.fn(),
  profilePhotoUri: (fileName: string) => `file:///documents/profile-photos/${fileName}`,
}));

const device = jest.mocked(Location);
const fetchMock = jest.fn();
let alert: jest.SpyInstance;

beforeEach(() => {
  jest.resetAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  jest.restoreAllMocks();
});

/** Opens the real app from src/app at `url` and waits until the database and the session are loaded. */
async function openApp(url = '/') {
  const app = await renderRouter('./src/app', { initialUrl: url });
  await waitFor(() => expect(screen.queryByLabelText('Loading')).toBeNull());
  return app;
}

async function signIn(email: string, password: string) {
  await fireEvent.changeText(await screen.findByPlaceholderText('you@example.com'), email);
  await fireEvent.changeText(screen.getByPlaceholderText('Your password'), password);
  await fireEvent.press(screen.getByRole('button', { name: 'Sign In' }));
}

/** Opens the app and signs in the demo rider, ending on Home with the saved places loaded. */
async function openHome() {
  const app = await openApp();
  await signIn(demoAccount.email, demoAccount.password);
  await screen.findByText('Where to?');
  await screen.findByRole('button', { name: 'University' });
  return app;
}

async function bookRide(destination = 'Smart Village') {
  await fireEvent.changeText(screen.getByPlaceholderText('Enter pickup location'), '  Madinaty Gate 1 ');
  await fireEvent.changeText(screen.getByPlaceholderText('Where are you going?'), destination);
  await fireEvent.press(screen.getByRole('button', { name: 'Choose a Ride' }));
  await fireEvent.press(await screen.findByRole('radio', { name: /OberXL/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Schedule Ride · EGP 200' }));
  await screen.findByText('Ride Scheduled!');
}

/** Presses a button of the last dialog, as the rider would. */
async function pressAlertButton(text: string) {
  const buttons: { text: string; onPress?: () => void }[] = alert.mock.lastCall?.[2] ?? [];
  const button = buttons.find((item) => item.text === text);
  if (!button?.onPress) throw new Error(`The dialog has no "${text}" button`);
  await act(async () => button.onPress!());
}

function phoneIsAt(latitude: number, longitude: number) {
  device.hasServicesEnabledAsync.mockResolvedValue(true);
  device.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true } as Location.LocationPermissionResponse);
  device.getCurrentPositionAsync.mockResolvedValue({ coords: { latitude, longitude } } as Location.LocationObject);
}

describe('signing in', () => {
  it('sends a signed-out rider to Sign In', async () => {
    await openApp('/trips');
    await waitFor(() => expect(screen).toHavePathname('/sign-in'));
  });

  it('marks the empty fields instead of signing in', async () => {
    await openApp();
    await fireEvent.press(await screen.findByRole('button', { name: 'Sign In' }));

    expect(screen.getByText('Enter a valid email address.')).toBeOnTheScreen();
    expect(screen.getByText('Enter your password.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/sign-in');
  });

  it('clears a field message as soon as the field is corrected', async () => {
    await openApp();
    await fireEvent.press(await screen.findByRole('button', { name: 'Sign In' }));
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'ali@ober.app');

    expect(screen.queryByText('Enter a valid email address.')).toBeNull();
    expect(screen.getByText('Enter your password.')).toBeOnTheScreen();
  });

  it('shows the error and stays on Sign In with a wrong password', async () => {
    await openApp();
    await signIn(demoAccount.email, 'wrong-password');
    expect(await screen.findByText('Email or password is incorrect.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/sign-in');
  });

  it('opens Home after signing in', async () => {
    await openApp();
    await signIn(demoAccount.email, demoAccount.password);
    expect(await screen.findByText('Where to?')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('shows every problem on the sign-up form at once and creates no account', async () => {
    await openApp();
    await fireEvent.press(await screen.findByRole('link', { name: 'Create an account' }));
    await fireEvent.changeText(await screen.findByPlaceholderText('you@example.com'), 'daniella@');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign Up' }));

    expect(screen.getByText('Enter your full name.')).toBeOnTheScreen();
    expect(screen.getByText('Enter a valid email address.')).toBeOnTheScreen();
    expect(screen.getByText(/Enter a valid phone number/)).toBeOnTheScreen();
    expect(screen.getByText('Password must be at least 6 characters.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/sign-up');
  });

  it('gives a new account an empty trip history', async () => {
    await openApp();
    await fireEvent.press(await screen.findByRole('link', { name: 'Create an account' }));
    await waitFor(() => expect(screen).toHavePathname('/sign-up'));

    await fireEvent.changeText(screen.getByPlaceholderText('Your name'), 'Daniella Amgad');
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'daniella@ober.app');
    await fireEvent.changeText(screen.getByPlaceholderText('+20 1001234567'), '01112223334');
    await fireEvent.changeText(screen.getByPlaceholderText('At least 6 characters'), 'secret1');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign Up' }));
    await screen.findByText('Where to?');

    await fireEvent.press(screen.getByLabelText(/^Trips, tab/));
    expect(await screen.findByText('No trips yet!')).toBeOnTheScreen();
  });

  it('returns to Sign In after signing out', async () => {
    await openHome();
    await fireEvent.press(screen.getByLabelText(/^Profile, tab/));
    await fireEvent.press(await screen.findByRole('button', { name: 'Sign Out' }));
    await waitFor(() => expect(screen).toHavePathname('/sign-in'));
  });
});

describe('booking a ride', () => {
  it('books, finds the ride in My Trips and cancels it', async () => {
    await openHome();

    await fireEvent.changeText(screen.getByPlaceholderText('Enter pickup location'), '  Madinaty Gate 1 ');
    await fireEvent.changeText(screen.getByPlaceholderText('Where are you going?'), 'Smart Village');
    await fireEvent.press(screen.getByRole('button', { name: 'Choose a Ride' }));
    await waitFor(() => expect(screen).toHavePathname('/ride/confirm'));
    expect(screen.getByText('Madinaty Gate 1')).toBeOnTheScreen();
    expect(screen.getByText('Smart Village')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('radio', { name: /OberXL/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Schedule Ride · EGP 200' }));
    expect(await screen.findByText('Ride Scheduled!')).toBeOnTheScreen();
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByText('Your OberXL is booked. It has been added to My Trips.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'View My Trips' }));
    await waitFor(() => expect(screen).toHavePathname('/trips'));
    await fireEvent.press(await screen.findByText('Smart Village'));
    await waitFor(() => expect(screen).toHavePathname(expect.stringMatching(/^\/trip\//)));
    expect(screen.getByText('Scheduled')).toBeOnTheScreen();
    expect(screen.getByText('EGP 200 (fixed price)')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel Ride' }));
    expect(alert).toHaveBeenCalledWith('Cancel this ride?', expect.any(String), expect.any(Array));
    await pressAlertButton('Cancel ride');
    expect(await screen.findByText('Cancelled')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Cancel Ride' })).toBeNull();
  });

  it('marks the missing address on Home instead of moving on', async () => {
    await openHome();
    await fireEvent.changeText(screen.getByPlaceholderText('Where are you going?'), 'City Stars Mall');
    await fireEvent.press(screen.getByRole('button', { name: 'Choose a Ride' }));

    expect(screen.getByText('Enter where to pick you up.')).toBeOnTheScreen();
    expect(screen.queryByText('Enter where you are going.')).toBeNull();
    expect(screen).toHavePathname('/');
  });

  it('refuses a trip that ends where it starts', async () => {
    await openHome();
    await fireEvent.changeText(screen.getByPlaceholderText('Enter pickup location'), 'City Stars Mall');
    await fireEvent.changeText(screen.getByPlaceholderText('Where are you going?'), 'city stars mall');
    await fireEvent.press(screen.getByRole('button', { name: 'Choose a Ride' }));

    expect(screen.getByText('Pickup and destination cannot be the same place.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('fills whichever address field was last focused from a saved place', async () => {
    await openHome();

    await fireEvent.press(screen.getByRole('button', { name: 'University' }));
    await fireEvent(screen.getByPlaceholderText('Enter pickup location'), 'focus');
    await fireEvent.press(screen.getByRole('button', { name: 'Home' }));

    expect(screen.getByPlaceholderText('Enter pickup location')).toHaveDisplayValue('Madinaty Gate 1');
    expect(screen.getByPlaceholderText('Where are you going?')).toHaveDisplayValue(
      'The British University in Egypt, El Sherouk'
    );
  });

  it('shows a message for a trip that is not in the history', async () => {
    await openHome();
    await testRouter.push('/trip/missing');
    expect(await screen.findByText('Trip not found')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Cancel Ride' })).toBeNull();
  });

  it('tells the rider when the booking could not reach Supabase, and stays on Choose Ride', async () => {
    await openHome();
    await fireEvent.changeText(screen.getByPlaceholderText('Enter pickup location'), 'Madinaty Gate 1');
    await fireEvent.changeText(screen.getByPlaceholderText('Where are you going?'), 'Smart Village');
    await fireEvent.press(screen.getByRole('button', { name: 'Choose a Ride' }));
    await screen.findByText('Choose your ride');

    failNextRequest();
    await fireEvent.press(screen.getByRole('button', { name: 'Schedule Ride · EGP 120' }));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'Could not schedule ride',
        'We could not reach the Ober server. Check your internet connection and try again.'
      )
    );
    expect(screen).toHavePathname('/ride/confirm');
  });
});

describe('data kept in Supabase', () => {
  it('opens signed in with the booked ride still in My Trips after the app restarts', async () => {
    const firstLaunch = await openHome();
    await bookRide('Smart Village');
    await firstLaunch.unmount();

    await openApp('/trips');

    expect(await screen.findByText('Smart Village')).toBeOnTheScreen();
    expect(screen).toHavePathname('/trips');
  });

  it('explains a build that has no Supabase address instead of starting', async () => {
    delete process.env.EXPO_PUBLIC_SUPABASE_URL;

    await renderRouter('./src/app', { initialUrl: '/' });

    expect(await screen.findByText('Ober is not connected to its server')).toBeOnTheScreen();
    expect(screen.queryByText('Welcome back')).toBeNull();
  });

  it('opens signed out when the saved session cannot be checked, so the rider can sign in again', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const firstLaunch = await openHome();
    await firstLaunch.unmount();

    failNextRequest();
    await openApp('/');

    expect(await screen.findByText('Welcome back')).toBeOnTheScreen();
  });
});

describe('using the phone location for the pickup', () => {
  it('asks Google for the address of where the phone is and fills the pickup with it', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY = 'test-key';
    phoneIsAt(30.1178, 31.6062);
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'OK', results: [{ formatted_address: 'El Sherouk City, Cairo, Egypt' }] }),
    });
    await openHome();

    await fireEvent.press(screen.getByRole('button', { name: 'Use my current location' }));

    await waitFor(() =>
      expect(screen.getByPlaceholderText('Enter pickup location')).toHaveDisplayValue('El Sherouk City, Cairo, Egypt')
    );
    expect(String(fetchMock.mock.calls[0][0])).toContain('latlng=30.1178,31.6062');
  });

  it('explains what to do when the rider refuses the location permission', async () => {
    device.hasServicesEnabledAsync.mockResolvedValue(true);
    device.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false } as Location.LocationPermissionResponse);
    await openHome();

    await fireEvent.press(screen.getByRole('button', { name: 'Use my current location' }));

    expect(await screen.findByText(/Ober needs the location permission/)).toBeOnTheScreen();
    expect(screen.getByPlaceholderText('Enter pickup location')).toHaveDisplayValue('');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the form usable when Google cannot be reached', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY = 'test-key';
    phoneIsAt(30.1178, 31.6062);
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    await openHome();

    await fireEvent.press(screen.getByRole('button', { name: 'Use my current location' }));

    expect(await screen.findByText(/Could not reach Google Maps/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Use my current location' })).toBeEnabled();
  });
});

describe('Google Maps on a trip', () => {
  async function openBookedTrip() {
    await openHome();
    await bookRide('Smart Village');
    await fireEvent.press(screen.getByRole('button', { name: 'View My Trips' }));
    await fireEvent.press(await screen.findByText('Smart Village'));
    await screen.findByText('Trip information');
  }

  it('opens the driving route in Google Maps', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openBookedTrip();

    await fireEvent.press(screen.getByRole('button', { name: 'Open Route in Google Maps' }));

    expect(openURL).toHaveBeenCalledWith(
      'https://www.google.com/maps/dir/?api=1&origin=Madinaty%20Gate%201&destination=Smart%20Village&travelmode=driving'
    );
  });

  it('says so when Google Maps cannot be opened', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No app can open this URL'));
    await openBookedTrip();

    await fireEvent.press(screen.getByRole('button', { name: 'Open Route in Google Maps' }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not open Google Maps', expect.any(String)));
  });

  /** Runs the app as a development or release build (`Bare`) or inside Expo Go on iOS (`StoreClient`). */
  function runIn(environment: ExecutionEnvironment) {
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY = 'test-key';
    jest.replaceProperty(Constants, 'executionEnvironment', environment);
  }

  /** Google's Geocoding API places Madinaty and Smart Village; any other address is unknown. */
  function googlePlacesTheAddresses() {
    const places: Record<string, { lat: number; lng: number }> = {
      'Madinaty Gate 1': { lat: 30.1, lng: 31.6 },
      'Smart Village': { lat: 30.07, lng: 31.02 },
    };
    fetchMock.mockImplementation(async (url: string) => {
      const address = decodeURIComponent(new URL(url).searchParams.get('address') ?? '');
      const location = places[address];
      const body = location ? { status: 'OK', results: [{ geometry: { location } }] } : { status: 'ZERO_RESULTS' };
      return { ok: true, status: 200, json: async () => body };
    });
  }

  it('shows no map without a Google Maps key', async () => {
    await openBookedTrip();

    expect(screen.queryByLabelText('Map with the pickup and the destination')).toBeNull();
    expect(screen.queryByTestId('google-map')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the trip on an interactive Google map, with marker A on the pickup and B on the destination', async () => {
    runIn(ExecutionEnvironment.Bare);
    googlePlacesTheAddresses();
    await openBookedTrip();

    const map = await screen.findByTestId('google-map');
    expect(map.props.provider).toBe('google');
    const [pickup, destination] = screen.getAllByTestId('map-marker');
    expect(pickup.props.coordinate).toEqual({ latitude: 30.1, longitude: 31.6 });
    expect(pickup.props.title).toBe('A · Pickup');
    expect(destination.props.coordinate).toEqual({ latitude: 30.07, longitude: 31.02 });
    expect(destination.props.description).toBe('Smart Village');
    expect(map.props.initialRegion.longitude).toBeCloseTo(31.31);
  });

  it('shows the map image instead when Google cannot place the addresses', async () => {
    runIn(ExecutionEnvironment.Bare);
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: 'REQUEST_DENIED' }) });
    await openBookedTrip();

    expect(await screen.findByLabelText('Map with the pickup and the destination')).toBeOnTheScreen();
    expect(screen.queryByTestId('google-map')).toBeNull();
  });

  it('shows the map image in Expo Go on iOS, which has no Google Maps SDK', async () => {
    runIn(ExecutionEnvironment.StoreClient);
    await openBookedTrip();

    const map = screen.getByLabelText('Map with the pickup and the destination');
    expect(map.props.source.uri).toContain('https://maps.googleapis.com/maps/api/staticmap?');
    expect(map.props.source.uri).toContain(encodeURIComponent('label:B|Smart Village'));
    expect(screen.queryByTestId('google-map')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('editing the profile', () => {
  async function openEditProfile() {
    await openHome();
    await fireEvent.press(screen.getByLabelText(/^Profile, tab/));
    await fireEvent.press(await screen.findByText('Edit profile'));
    await screen.findByRole('button', { name: 'Save Changes' });
  }

  it('marks an invalid phone number and keeps the old profile', async () => {
    await openEditProfile();
    await fireEvent.changeText(screen.getByLabelText('Phone Number'), '12345');
    await fireEvent.press(screen.getByRole('button', { name: 'Save Changes' }));

    expect(screen.getByText(/Enter a valid phone number/)).toBeOnTheScreen();
    expect(screen).toHavePathname('/edit-profile');
  });

  it('tells the rider to open the link Supabase emails before the new address is used', async () => {
    await openEditProfile();
    await fireEvent.changeText(screen.getByLabelText('Email Address'), 'ali.zahi@ober.app');
    await fireEvent.press(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByText(/We sent a link to ali\.zahi@ober\.app/)).toBeOnTheScreen();
    expect(screen).toHavePathname('/profile');
    expect(screen.getAllByText('ali@ober.app').length).toBeGreaterThan(0);
  });

  it('shows the photo the rider chose', async () => {
    jest.mocked(pickProfilePhoto).mockResolvedValue('profile-1.jpg');
    await openEditProfile();

    await fireEvent.press(screen.getByRole('button', { name: 'Choose Photo' }));

    const photo = await screen.findByLabelText('Profile photo');
    expect(photo.props.source.uri).toBe('file:///documents/profile-photos/profile-1.jpg');
    expect(pickProfilePhoto).toHaveBeenCalledWith('library');
    expect(screen.getByRole('button', { name: 'Remove Photo' })).toBeOnTheScreen();
  });

  it('explains why the camera could not be used', async () => {
    jest
      .mocked(pickProfilePhoto)
      .mockRejectedValue(new AppError('photo/unavailable', 'The camera is not available on this device.'));
    await openEditProfile();

    await fireEvent.press(screen.getByRole('button', { name: 'Take Photo' }));

    expect(await screen.findByText('The camera is not available on this device.')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Profile photo')).toBeNull();
  });
});
