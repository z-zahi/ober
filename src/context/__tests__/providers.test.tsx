import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { confirmEmailChange, failNextRequest } from '../../../__mocks__/@supabase/supabase-js';
import type { SignUpInput } from '../../features/account/types';
import { splitTrips } from '../../features/bookings/schedule';
import type { NewRide } from '../../features/bookings/types';
import { demoAccount } from '../../features/demo-data';
import { STORAGE_ERROR } from '../../lib/errors';
import { deleteProfilePhoto } from '../../services/profile-photo';
import { AuthProvider, useAuth } from '../auth-context';
import { DatabaseProvider } from '../database-context';
import { PlacesProvider, usePlaces } from '../places-context';
import { RidesProvider, useRides } from '../rides-context';

// Photo files live on the device; here we only check that the provider cleans up the old one.
jest.mock('../../services/profile-photo', () => ({ deleteProfilePhoto: jest.fn() }));

const HOUR = 60 * 60 * 1000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

const newRider: SignUpInput = {
  fullName: 'Daniella Amgad',
  email: 'daniella@ober.app',
  phone: '+20 1112223334',
  password: 'secret1',
};

const booking: NewRide = {
  pickup: 'Madinaty Gate 1',
  destination: 'Cairo International Airport, Terminal 3',
  carType: 'OberX',
  paymentMethod: 'Cash',
  scheduledAt: inHours(2),
};

function Providers({ children }: { children: ReactNode }) {
  return (
    <DatabaseProvider>
      <AuthProvider>
        <RidesProvider>
          <PlacesProvider>{children}</PlacesProvider>
        </RidesProvider>
      </AuthProvider>
    </DatabaseProvider>
  );
}

/**
 * Renders the providers like the root layout does and exposes their hooks.
 * Calling it again in the same test is the app being closed and opened: the database is still there.
 */
async function renderApp() {
  const { result, unmount } = await renderHook(
    () => ({ auth: useAuth(), rides: useRides(), places: usePlaces() }),
    { wrapper: Providers }
  );
  // The hooks only exist once the database is open and the saved session has been read.
  await waitFor(() => expect(result.current).not.toBeNull());
  const app = () => result.current;
  // Each action runs in its own act() so the next one sees the updated state, as it would after a tap.
  const run = <T,>(action: (current: ReturnType<typeof app>) => T | Promise<T>) => act(async () => action(app()));
  return { app, run, closeApp: unmount };
}

async function signInDemo() {
  const session = await renderApp();
  expect(await session.run(({ auth }) => auth.signIn(demoAccount.email, demoAccount.password))).toBeNull();
  await waitFor(() => expect(session.app().rides.rides).toHaveLength(3));
  await waitFor(() => expect(session.app().places.places).toHaveLength(2));
  return session;
}

/** Makes the next request to Supabase fail, as it does without a connection. */
function failNextWrite() {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  failNextRequest();
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('AuthProvider', () => {
  it('starts signed out', async () => {
    const { app } = await renderApp();
    expect(app().auth.user).toBeNull();
  });

  it('signs in with the email in any case and with extra spaces', async () => {
    const { app, run } = await renderApp();
    expect(await run(({ auth }) => auth.signIn('  ALI@Ober.app ', demoAccount.password))).toBeNull();
    expect(app().auth.user).toMatchObject({ email: 'ali@ober.app', fullName: demoAccount.fullName });
  });

  it('gives the same message for a wrong password and an unknown email', async () => {
    const { app, run } = await renderApp();
    expect(await run(({ auth }) => auth.signIn(demoAccount.email, 'wrong-password'))).toBe(
      'Email or password is incorrect.'
    );
    expect(await run(({ auth }) => auth.signIn('nobody@ober.app', demoAccount.password))).toBe(
      'Email or password is incorrect.'
    );
    expect(app().auth.user).toBeNull();
  });

  it('signs up, trims the details and starts with cash', async () => {
    const { app, run } = await renderApp();
    const error = await run(({ auth }) =>
      auth.signUp({ ...newRider, fullName: ' Daniella Amgad ', email: ' daniella@ober.app ' })
    );
    expect(error).toBeNull();
    expect(app().auth.user).toMatchObject({
      fullName: 'Daniella Amgad',
      email: 'daniella@ober.app',
      paymentMethod: 'Cash',
    });
  });

  it('lets a new account sign out and sign back in with its password', async () => {
    const { app, run } = await renderApp();
    await run(({ auth }) => auth.signUp(newRider));
    const id = app().auth.user?.id;
    await run(({ auth }) => auth.signOut());
    expect(app().auth.user).toBeNull();
    expect(await run(({ auth }) => auth.signIn(newRider.email, newRider.password))).toBeNull();
    expect(app().auth.user?.id).toBe(id);
  });

  it('refuses a second account with the same email in another case', async () => {
    const { app, run } = await renderApp();
    const error = await run(({ auth }) => auth.signUp({ ...newRider, email: 'ALI@OBER.APP' }));
    expect(error).toBe('An account with this email already exists.');
    expect(app().auth.user).toBeNull();
  });

  it('does not create an account when the form is invalid', async () => {
    const { run } = await renderApp();
    expect(await run(({ auth }) => auth.signUp({ ...newRider, password: '123' }))).toMatch(/6 characters/);
    expect(await run(({ auth }) => auth.signIn(newRider.email, '123'))).toBe('Email or password is incorrect.');
  });

  it('saves a trimmed profile and keeps the same email in another case, in lower case as Supabase does', async () => {
    const { app, run } = await signInDemo();
    const error = await run(({ auth }) =>
      auth.updateProfile({ fullName: ' Ali Z ', email: 'ALI@ober.app', phone: ' 01001234567 ' })
    );
    expect(error).toBeNull();
    expect(app().auth.user).toMatchObject({ fullName: 'Ali Z', email: 'ali@ober.app', phone: '01001234567' });
  });

  it('saves the other details and waits for the link before showing a new email', async () => {
    const { app, run } = await signInDemo();
    const error = await run(({ auth }) =>
      auth.updateProfile({ fullName: 'Ali Z', email: ' Ali.Zahi@Ober.app ', phone: demoAccount.phone })
    );
    expect(error).toBeNull();
    expect(app().auth.user).toMatchObject({ fullName: 'Ali Z', email: demoAccount.email });
    expect(app().auth.pendingEmail).toBe('ali.zahi@ober.app');

    // Opening the link changes the address; the next launch shows it.
    confirmEmailChange('ali.zahi@ober.app');
    const reopened = await renderApp();
    expect(reopened.app().auth.user?.email).toBe('ali.zahi@ober.app');
  });

  it("refuses to take another account's email and leaves the profile unchanged", async () => {
    const { app, run } = await renderApp();
    await run(({ auth }) => auth.signUp(newRider));
    const error = await run(({ auth }) =>
      auth.updateProfile({ fullName: newRider.fullName, email: demoAccount.email, phone: newRider.phone })
    );
    expect(error).toBe('Another account already uses this email.');
    expect(app().auth.user?.email).toBe(newRider.email);
  });

  it('keeps the old profile when the new details are invalid', async () => {
    const { app, run } = await signInDemo();
    const error = await run(({ auth }) => auth.updateProfile({ fullName: demoAccount.fullName, email: demoAccount.email, phone: '123' }));
    expect(error).toMatch(/phone number/);
    expect(app().auth.user?.phone).toBe(demoAccount.phone);
  });

  it('remembers the chosen payment method', async () => {
    const { app, run } = await signInDemo();
    await run(({ auth }) => auth.setPaymentMethod('Wallet'));
    expect(app().auth.user?.paymentMethod).toBe('Wallet');
  });

  it('throws a clear error outside the provider', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(renderHook(() => useAuth())).rejects.toThrow('useAuth must be used inside AuthProvider');
  });
});

describe('RidesProvider', () => {
  it('needs a signed-in rider to book', async () => {
    const { run } = await renderApp();
    expect(await run(({ rides }) => rides.addRide(booking))).toEqual({ error: 'Sign in to book a ride.' });
  });

  it('books a scheduled ride for the signed-in rider and lists it first', async () => {
    const { app, run } = await signInDemo();
    const { ride, error } = await run(({ rides }) => rides.addRide(booking));
    expect(error).toBeUndefined();
    expect(ride).toMatchObject({ ...booking, riderId: app().auth.user!.id, status: 'Scheduled' });
    expect(app().rides.rides[0].id).toBe(ride!.id);
    expect(app().rides.getRide(ride!.id)).toEqual(ride);
    expect(splitTrips(app().rides.rides).upcoming.map((item) => item.id)).toEqual([ride!.id]);
  });

  it.each([
    ['a past time', { scheduledAt: inHours(-1) }, 'Please choose a future date and time.'],
    ['a time beyond 30 days', { scheduledAt: inHours(31 * 24) }, 'Rides can be scheduled up to 30 days ahead.'],
    ['an invalid time', { scheduledAt: 'not a date' }, 'Choose a date and time for your ride.'],
    ['a blank pickup', { pickup: '   ' }, 'Enter where to pick you up.'],
    ['a blank destination', { destination: '' }, 'Enter where you are going.'],
    ['the same place twice', { destination: ' madinaty gate 1 ' }, 'Pickup and destination cannot be the same place.'],
    ['a ride option that does not exist', { carType: 'OberLimo' }, 'Choose one of the ride options.'],
  ])('refuses %s and books nothing', async (_case, change, message) => {
    const { app, run } = await signInDemo();
    const before = app().rides.rides.length;
    expect(await run(({ rides }) => rides.addRide({ ...booking, ...change }))).toEqual({ error: message });
    expect(app().rides.rides).toHaveLength(before);
  });

  it('keeps a cancelled ride in history and moves it to past trips', async () => {
    const { app, run } = await signInDemo();
    const { ride } = await run(({ rides }) => rides.addRide(booking));
    expect(await run(({ rides }) => rides.cancelRide(ride!.id))).toBeNull();

    expect(app().rides.getRide(ride!.id)).toEqual({ ...ride, status: 'Cancelled' });
    const { upcoming, past } = splitTrips(app().rides.rides);
    expect(upcoming).toEqual([]);
    expect(past.map((item) => item.id)).toContain(ride!.id);
  });

  it('cancels only the chosen ride', async () => {
    const { app, run } = await signInDemo();
    const first = (await run(({ rides }) => rides.addRide(booking))).ride!;
    const second = (await run(({ rides }) => rides.addRide({ ...booking, scheduledAt: inHours(5) }))).ride!;
    await run(({ rides }) => rides.cancelRide(first.id));
    expect(app().rides.getRide(second.id)?.status).toBe('Scheduled');
  });

  it('refuses to cancel twice, a completed ride or an unknown ride', async () => {
    const { app, run } = await signInDemo();
    const completed = app().rides.rides.find((item) => item.status === 'Completed')!;
    const { ride } = await run(({ rides }) => rides.addRide(booking));
    await run(({ rides }) => rides.cancelRide(ride!.id));

    const refused = 'This ride can no longer be cancelled.';
    expect(await run(({ rides }) => rides.cancelRide(ride!.id))).toBe(refused);
    expect(await run(({ rides }) => rides.cancelRide(completed.id))).toBe(refused);
    expect(await run(({ rides }) => rides.cancelRide('missing'))).toBe(refused);
    expect(app().rides.getRide(ride!.id)?.status).toBe('Cancelled');
    expect(app().rides.getRide(completed.id)?.status).toBe('Completed');
  });

  it('keeps the payment method a ride was booked with after the preference changes', async () => {
    const { app, run } = await signInDemo();
    const { ride } = await run(({ rides }) => rides.addRide({ ...booking, paymentMethod: 'Card' }));
    await run(({ auth }) => auth.setPaymentMethod('Wallet'));
    expect(app().rides.getRide(ride!.id)?.paymentMethod).toBe('Card');
  });
});

describe('RidesProvider prices', () => {
  it('charges the fare of the chosen ride option', async () => {
    const { run } = await signInDemo();
    expect((await run(({ rides }) => rides.addRide(booking))).ride?.price).toBe(120);
    expect((await run(({ rides }) => rides.addRide({ ...booking, carType: 'OberXL' }))).ride?.price).toBe(200);
  });
});

describe('PlacesProvider', () => {
  it('needs a signed-in rider to save a place', async () => {
    const { run } = await renderApp();
    expect(await run(({ places }) => places.addPlace('Gym', 'Golds Gym'))).toBe('Sign in to save places.');
  });

  it('saves a trimmed place and removes it again', async () => {
    const { app, run } = await signInDemo();
    expect(await run(({ places }) => places.addPlace('  Gym ', ' Golds Gym, Madinaty '))).toBeNull();
    const gym = app().places.places.find((place) => place.label === 'Gym');
    expect(gym).toMatchObject({ address: 'Golds Gym, Madinaty', userId: app().auth.user!.id });

    await run(({ places }) => places.removePlace(gym!.id));
    expect(app().places.places.map((place) => place.label)).toEqual(['Home', 'University']);
  });

  it('refuses a second place with the same name', async () => {
    const { app, run } = await signInDemo();
    expect(await run(({ places }) => places.addPlace('HOME', 'Somewhere else'))).toBe(
      'You already have a place called HOME.'
    );
    expect(app().places.places).toHaveLength(2);
  });
});

describe('separate accounts', () => {
  it("never shows the demo rider's trips or places to a new account", async () => {
    const { app, run } = await signInDemo();
    expect(app().rides.rides).toHaveLength(3);
    expect(app().places.places).toHaveLength(2);
    const demoRide = app().rides.rides[0].id;

    await run(({ auth }) => auth.signOut());
    expect(app().rides.rides).toEqual([]);
    expect(app().places.places).toEqual([]);

    await run(({ auth }) => auth.signUp(newRider));
    expect(app().auth.user?.email).toBe(newRider.email);
    expect(app().rides.rides).toEqual([]);
    expect(app().places.places).toEqual([]);
    expect(app().rides.getRide(demoRide)).toBeUndefined();
  });

  it("does not let a new account cancel the demo rider's ride", async () => {
    const { app, run } = await signInDemo();
    const { ride } = await run(({ rides }) => rides.addRide(booking));
    await run(({ auth }) => auth.signOut());
    await run(({ auth }) => auth.signUp(newRider));

    expect(await run(({ rides }) => rides.cancelRide(ride!.id))).toBe('This ride can no longer be cancelled.');

    await run(({ auth }) => auth.signOut());
    await run(({ auth }) => auth.signIn(demoAccount.email, demoAccount.password));
    await waitFor(() => expect(app().rides.getRide(ride!.id)?.status).toBe('Scheduled'));
  });

  it("keeps each account's own records after switching back and forth", async () => {
    const { app, run } = await renderApp();
    await run(({ auth }) => auth.signUp(newRider));
    const { ride } = await run(({ rides }) => rides.addRide(booking));
    expect(await run(({ places }) => places.addPlace('Home', 'Rehab City'))).toBeNull();

    await run(({ auth }) => auth.signOut());
    await run(({ auth }) => auth.signIn(demoAccount.email, demoAccount.password));
    await waitFor(() => expect(app().rides.rides).toHaveLength(3));
    expect(app().rides.rides.map((item) => item.id)).not.toContain(ride!.id);
    await waitFor(() =>
      expect(app().places.places.find((place) => place.label === 'Home')?.address).toBe('Madinaty Gate 1')
    );

    await run(({ auth }) => auth.signOut());
    await run(({ auth }) => auth.signIn(newRider.email, newRider.password));
    await waitFor(() => expect(app().rides.rides.map((item) => item.id)).toEqual([ride!.id]));
    await waitFor(() => expect(app().places.places.map((place) => place.address)).toEqual(['Rehab City']));
  });
});

describe('data kept in Supabase', () => {
  it('opens signed in after the app restarts', async () => {
    const first = await signInDemo();
    await first.closeApp();

    const { app } = await renderApp();
    expect(app().auth.user?.email).toBe(demoAccount.email);
    await waitFor(() => expect(app().rides.rides).toHaveLength(3));
  });

  it('opens signed out after the rider signed out', async () => {
    const first = await signInDemo();
    await first.run(({ auth }) => auth.signOut());
    await first.closeApp();

    const { app } = await renderApp();
    expect(app().auth.user).toBeNull();
  });

  it('keeps a booking and its cancellation after the app restarts', async () => {
    const first = await signInDemo();
    const kept = (await first.run(({ rides }) => rides.addRide(booking))).ride!;
    const cancelled = (await first.run(({ rides }) => rides.addRide({ ...booking, scheduledAt: inHours(5) }))).ride!;
    await first.run(({ rides }) => rides.cancelRide(cancelled.id));
    await first.closeApp();

    const { app } = await renderApp();
    await waitFor(() => expect(app().rides.rides).toHaveLength(5));
    expect(app().rides.getRide(kept.id)).toEqual(kept);
    expect(app().rides.getRide(cancelled.id)?.status).toBe('Cancelled');
  });

  it('keeps a new account, its profile changes and its saved place after the app restarts', async () => {
    const first = await renderApp();
    await first.run(({ auth }) => auth.signUp(newRider));
    await first.run(({ auth }) => auth.updateProfile({ ...newRider, fullName: 'Daniella A.' }));
    await first.run(({ auth }) => auth.setPaymentMethod('Card'));
    await first.run(({ places }) => places.addPlace('Home', 'Rehab City'));
    await first.closeApp();

    const { app } = await renderApp();
    expect(app().auth.user).toMatchObject({ fullName: 'Daniella A.', paymentMethod: 'Card' });
    await waitFor(() => expect(app().places.places.map((place) => place.address)).toEqual(['Rehab City']));
  });

  it('forgets a removed place after the app restarts', async () => {
    const first = await signInDemo();
    const home = first.app().places.places.find((place) => place.label === 'Home')!;
    expect(await first.run(({ places }) => places.removePlace(home.id))).toBeNull();
    await first.closeApp();

    const { app } = await renderApp();
    await waitFor(() => expect(app().places.places.map((place) => place.label)).toEqual(['University']));
  });

  it('remembers the profile photo and deletes the file of the photo it replaces', async () => {
    const first = await signInDemo();
    expect(await first.run(({ auth }) => auth.setPhoto('profile-1.jpg'))).toBeNull();
    expect(deleteProfilePhoto).not.toHaveBeenCalled();
    expect(await first.run(({ auth }) => auth.setPhoto('profile-2.jpg'))).toBeNull();
    expect(deleteProfilePhoto).toHaveBeenCalledWith('profile-1.jpg');
    await first.closeApp();

    const { app } = await renderApp();
    expect(app().auth.user?.photo).toBe('profile-2.jpg');
  });
});

describe('when Supabase cannot be reached', () => {
  it('tells the rider the booking failed and does not list a ride that was not saved', async () => {
    const { app, run } = await signInDemo();
    failNextWrite();

    expect(await run(({ rides }) => rides.addRide(booking))).toEqual({ error: STORAGE_ERROR });
    expect(app().rides.rides).toHaveLength(3);
  });

  it('keeps a ride scheduled when cancelling it could not be saved', async () => {
    const { app, run } = await signInDemo();
    const { ride } = await run(({ rides }) => rides.addRide(booking));
    failNextWrite();

    expect(await run(({ rides }) => rides.cancelRide(ride!.id))).toBe(STORAGE_ERROR);
    expect(app().rides.getRide(ride!.id)?.status).toBe('Scheduled');
  });

  it('keeps the old profile when the change could not be saved', async () => {
    const { app, run } = await signInDemo();
    failNextWrite();

    expect(await run(({ auth }) => auth.updateProfile({ fullName: 'Someone Else', email: demoAccount.email, phone: demoAccount.phone }))).toBe(
      STORAGE_ERROR
    );
    expect(app().auth.user?.fullName).toBe(demoAccount.fullName);
  });

  it('does not sign in an account that could not be created', async () => {
    const { app, run } = await renderApp();
    failNextWrite();

    expect(await run(({ auth }) => auth.signUp(newRider))).toBe(STORAGE_ERROR);
    expect(app().auth.user).toBeNull();
  });

  it('does not list a place that could not be saved, and keeps one that could not be removed', async () => {
    const { app, run } = await signInDemo();
    failNextWrite();
    expect(await run(({ places }) => places.addPlace('Gym', 'Golds Gym'))).toBe(STORAGE_ERROR);
    expect(app().places.places).toHaveLength(2);

    failNextWrite();
    expect(await run(({ places }) => places.removePlace(app().places.places[0].id))).toBe(STORAGE_ERROR);
    expect(app().places.places).toHaveLength(2);
  });
});
