import { confirmEmailChange, failNextRequest, tableRows } from '../../../__mocks__/@supabase/supabase-js';
import { demoAccount } from '../../features/demo-data';
import { openDatabase } from '../database';
import { deletePlace, insertPlace, listPlaces } from '../places-repository';
import { insertRide, listRides, updateRideStatus, type RideInput } from '../rides-repository';
import {
  changeEmail,
  restoreSession,
  saveProfile,
  signInAccount,
  signOutAccount,
  signUpAccount,
} from '../users-repository';

const HOUR = 60 * 60 * 1000;

const daniella = { fullName: 'Daniella Amgad', email: 'daniella@ober.app', phone: '+20 1112223334', password: 'secret1' };

const booking: RideInput = {
  pickup: 'Madinaty Gate 1',
  destination: 'Smart Village',
  carType: 'OberXL',
  price: 200,
  paymentMethod: 'Card',
  scheduledAt: new Date(Date.now() + 24 * HOUR).toISOString(),
};

/** Signs in the demo rider and returns the connection and the rider's id. */
async function asDemo() {
  const db = openDatabase();
  const user = await signInAccount(db, demoAccount.email, demoAccount.password);
  return { db, id: user!.id };
}

/** Signs up Daniella; the connection is then signed in as her. */
async function asDaniella() {
  const db = openDatabase();
  const user = await signUpAccount(db, daniella);
  if (user === 'taken') throw new Error('Daniella already exists');
  return { db, id: user.id };
}

describe('accounts', () => {
  it('signs in the demo rider with the email in any case', async () => {
    const user = await signInAccount(openDatabase(), '  ALI@Ober.app ', demoAccount.password);

    expect(user).toMatchObject({ fullName: 'Ali Zahi', email: 'ali@ober.app', paymentMethod: 'Cash', photo: null });
  });

  it('answers null for a wrong password or an unknown email', async () => {
    const db = openDatabase();
    expect(await signInAccount(db, demoAccount.email, 'wrong-password')).toBeNull();
    expect(await signInAccount(db, 'nobody@ober.app', demoAccount.password)).toBeNull();
  });

  it('creates the profile from the name and phone given at sign-up', async () => {
    const { id } = await asDaniella();

    expect(tableRows('profiles').find((row) => row.id === id)).toMatchObject({
      full_name: 'Daniella Amgad',
      email: 'daniella@ober.app',
      phone: '+20 1112223334',
      payment_method: 'Cash',
    });
  });

  it('refuses a second account with an email that is already used, in any case', async () => {
    expect(await signUpAccount(openDatabase(), { ...daniella, email: 'ALI@OBER.APP' })).toBe('taken');
  });

  it('never keeps the password in the riders’ tables', async () => {
    await asDaniella();
    expect(JSON.stringify(tableRows('profiles'))).not.toContain(daniella.password);
  });

  it('saves a changed profile, payment method and photo', async () => {
    const { db, id } = await asDaniella();
    const changed = { id, fullName: 'Daniella A.', email: daniella.email, phone: '01112223334', paymentMethod: 'Wallet' as const, photo: 'p.jpg' };

    await saveProfile(db, changed);

    expect(await restoreSession(openDatabase())).toEqual(changed);
  });

  it('keeps the old email until the confirmation link is opened, then copies the new one to the profile', async () => {
    const { db } = await asDaniella();

    expect(await changeEmail(db, ' Dani@Ober.app ')).toBe('confirm');
    expect((await restoreSession(db))?.email).toBe('daniella@ober.app');

    confirmEmailChange('dani@ober.app');
    expect((await restoreSession(db))?.email).toBe('dani@ober.app');
    await signOutAccount(db);
    expect(await signInAccount(db, 'dani@ober.app', daniella.password)).not.toBeNull();
  });

  it("refuses to take another account's email", async () => {
    const { db } = await asDaniella();
    expect(await changeEmail(db, demoAccount.email)).toBe('taken');
  });

  it('throws when Supabase cannot be reached, so the screen can say so', async () => {
    failNextRequest();
    await expect(signInAccount(openDatabase(), demoAccount.email, demoAccount.password)).rejects.toBeTruthy();
  });
});

describe('the signed-in rider', () => {
  it('is nobody on a fresh install', async () => {
    expect(await restoreSession(openDatabase())).toBeNull();
  });

  it('is remembered after the app restarts and forgotten after signing out', async () => {
    const { id } = await asDemo();
    expect((await restoreSession(openDatabase()))?.id).toBe(id);

    await signOutAccount(openDatabase());
    expect(await restoreSession(openDatabase())).toBeNull();
  });
});

describe('rides', () => {
  it('starts with the demo rider’s three past trips, newest booking first', async () => {
    const { db, id } = await asDemo();
    const rides = await listRides(db, id);

    expect(rides.map((ride) => ride.status)).toEqual(['Completed', 'Cancelled', 'Completed']);
    expect(new Date(rides[0].bookedAt).getTime()).toBeGreaterThan(new Date(rides[1].bookedAt).getTime());
  });

  it('books a ride and gets back the id, booking time and status the server gave it', async () => {
    const { db, id } = await asDemo();
    const ride = await insertRide(db, booking);

    expect(ride).toMatchObject({ ...booking, riderId: id, status: 'Scheduled' });
    expect(ride.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Math.abs(new Date(ride.bookedAt).getTime() - Date.now())).toBeLessThan(5000);
    expect((await listRides(openDatabase(), id))[0]).toEqual(ride);
  });

  it('is refused by the server when the fare does not match the ride option', async () => {
    const { db } = await asDemo();
    await expect(insertRide(db, { ...booking, price: 1 })).rejects.toMatchObject({ code: '23514' });
  });

  it('cancels a ride for its own rider and reports that it changed', async () => {
    const { db, id } = await asDemo();
    const ride = await insertRide(db, booking);

    expect(await updateRideStatus(db, ride.id, id, 'Cancelled')).toBe(true);
    expect((await listRides(db, id))[0].status).toBe('Cancelled');
  });

  it("never shows or changes another rider's rides", async () => {
    const demo = await asDemo();
    const ride = await insertRide(demo.db, booking);
    const other = await asDaniella();

    expect(await listRides(other.db, demo.id)).toEqual([]);
    expect(await updateRideStatus(other.db, ride.id, demo.id, 'Cancelled')).toBe(false);
    expect(tableRows('rides').find((row) => row.id === ride.id)?.status).toBe('Scheduled');
  });

  it('shows nothing to someone who is not signed in', async () => {
    await expect(listRides(openDatabase(), 'anyone')).rejects.toMatchObject({ code: '42501' });
  });
});

describe('saved places', () => {
  it('keeps a new place, in the order they were added', async () => {
    const { db, id } = await asDemo();
    const gym = await insertPlace(db, { label: 'Gym', address: 'Golds Gym, Madinaty' });

    expect(gym).toMatchObject({ userId: id, label: 'Gym', address: 'Golds Gym, Madinaty' });
    expect((await listPlaces(openDatabase(), id)).map((place) => place.label)).toEqual(['Home', 'University', 'Gym']);
  });

  it('removes a place for its owner only', async () => {
    const demo = await asDemo();
    const gym = await insertPlace(demo.db, { label: 'Gym', address: 'Golds Gym, Madinaty' });
    const other = await asDaniella();

    expect(await deletePlace(other.db, gym.id, other.id)).toBe(false);
    expect(tableRows('saved_places').some((row) => row.id === gym.id)).toBe(true);

    await signInAccount(demo.db, demoAccount.email, demoAccount.password);
    expect(await deletePlace(demo.db, gym.id, demo.id)).toBe(true);
    expect(tableRows('saved_places').some((row) => row.id === gym.id)).toBe(false);
  });
});
