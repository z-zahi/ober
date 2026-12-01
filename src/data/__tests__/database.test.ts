import type { SavedPlace, User } from '../../features/account/types';
import type { Ride } from '../../features/bookings/types';
import { demoAccount } from '../../features/demo-data';
import { openDatabase } from '../database';
import { createCredentials, hashPassword, passwordMatches } from '../passwords';
import { deletePlace, insertPlace, listPlaces } from '../places-repository';
import { insertRide, listRides, updateRideStatus } from '../rides-repository';
import {
  findAccountByEmail,
  findUserById,
  insertAccount,
  isEmailTaken,
  loadSessionUserId,
  saveSessionUserId,
  updateUser,
} from '../users-repository';

const demoId = demoAccount.user.id;

const daniella: User = {
  id: 'u2',
  fullName: 'Daniella Amgad',
  email: 'daniella@ober.app',
  phone: '+20 1112223334',
  paymentMethod: 'Cash',
  photo: null,
};

const HOUR = 60 * 60 * 1000;

const booking: Ride = {
  id: 'r9',
  riderId: demoId,
  pickup: 'Madinaty Gate 1',
  destination: 'Smart Village',
  carType: 'OberXL',
  price: 200,
  paymentMethod: 'Card',
  bookedAt: new Date().toISOString(),
  scheduledAt: new Date(Date.now() + 24 * HOUR).toISOString(),
  status: 'Scheduled',
};

const gym: SavedPlace = { id: 'p9', userId: demoId, label: 'Gym', address: 'Golds Gym, Madinaty' };

async function addDaniella() {
  const db = await openDatabase();
  await insertAccount(db, { user: daniella, ...(await createCredentials('secret1')) });
  return db;
}

describe('opening the database', () => {
  it('starts with the demo rider, two saved places and three past trips', async () => {
    const db = await openDatabase();

    expect(await findUserById(db, demoId)).toEqual({ ...demoAccount.user, photo: null });
    expect((await listPlaces(db, demoId)).map((place) => place.label)).toEqual(['Home', 'University']);
    expect((await listRides(db, demoId)).map((ride) => ride.status).sort()).toEqual([
      'Cancelled',
      'Completed',
      'Completed',
    ]);
  });

  it('does not add the demo data again when the app is opened a second time', async () => {
    await openDatabase();
    const db = await openDatabase();

    expect(await listRides(db, demoId)).toHaveLength(3);
    expect(await listPlaces(db, demoId)).toHaveLength(2);
  });

  it('keeps the demo password as a salted hash, never as typed', async () => {
    const db = await openDatabase();
    const account = await findAccountByEmail(db, demoAccount.user.email);

    expect(account?.passwordHash).toMatch(/^[0-9a-f]{64}$/);
    expect(account?.passwordHash).not.toContain(demoAccount.password);
    expect(await passwordMatches(demoAccount.password, account!)).toBe(true);
    expect(await passwordMatches('wrong-password', account!)).toBe(false);
  });
});

describe('passwords', () => {
  it('gives two accounts with the same password different hashes', async () => {
    const first = await createCredentials('secret1');
    const second = await createCredentials('secret1');

    expect(first.passwordSalt).not.toBe(second.passwordSalt);
    expect(first.passwordHash).not.toBe(second.passwordHash);
  });

  it('gives the same hash for the same password and salt', async () => {
    expect(await hashPassword('secret1', 'salt')).toBe(await hashPassword('secret1', 'salt'));
    expect(await hashPassword('secret1', 'salt')).not.toBe(await hashPassword('secret2', 'salt'));
  });
});

describe('accounts', () => {
  it('finds an account by its email in any case', async () => {
    const db = await addDaniella();
    expect((await findAccountByEmail(db, '  DANIELLA@Ober.app '))?.user).toEqual(daniella);
  });

  it('finds nothing for an email that has no account', async () => {
    const db = await openDatabase();
    expect(await findAccountByEmail(db, 'nobody@ober.app')).toBeNull();
    expect(await findUserById(db, 'missing')).toBeNull();
  });

  it('refuses a second account with an email that is already used', async () => {
    const db = await addDaniella();
    const copy = { user: { ...daniella, id: 'u3', email: 'Daniella@OBER.app' }, ...(await createCredentials('other12')) };

    await expect(insertAccount(db, copy)).rejects.toThrow();
    expect(await findUserById(db, 'u3')).toBeNull();
  });

  it('knows an email is taken, except by the rider who already has it', async () => {
    const db = await addDaniella();

    expect(await isEmailTaken(db, 'DANIELLA@ober.app')).toBe(true);
    expect(await isEmailTaken(db, 'daniella@ober.app', daniella.id)).toBe(false);
    expect(await isEmailTaken(db, 'free@ober.app')).toBe(false);
  });

  it('saves a changed profile, payment method and photo', async () => {
    const db = await addDaniella();
    const changed: User = { ...daniella, fullName: 'Daniella A.', phone: '01112223334', paymentMethod: 'Wallet', photo: 'u2.jpg' };

    await updateUser(db, changed);

    expect(await findUserById(await openDatabase(), daniella.id)).toEqual(changed);
  });
});

describe('the signed-in rider', () => {
  it('is nobody on a fresh install', async () => {
    expect(await loadSessionUserId(await openDatabase())).toBeNull();
  });

  it('is remembered after the app restarts and forgotten after signing out', async () => {
    await saveSessionUserId(await openDatabase(), demoId);
    expect(await loadSessionUserId(await openDatabase())).toBe(demoId);

    await saveSessionUserId(await openDatabase(), null);
    expect(await loadSessionUserId(await openDatabase())).toBeNull();
  });

  it('is replaced when another rider signs in', async () => {
    const db = await addDaniella();
    await saveSessionUserId(db, demoId);
    await saveSessionUserId(db, daniella.id);
    expect(await loadSessionUserId(db)).toBe(daniella.id);
  });
});

describe('rides', () => {
  it('keeps a booking after the app restarts', async () => {
    await insertRide(await openDatabase(), booking);

    const rides = await listRides(await openDatabase(), demoId);
    expect(rides).toContainEqual(booking);
  });

  it('lists the newest booking first and only the rides of that rider', async () => {
    const db = await addDaniella();
    await insertRide(db, booking);
    await insertRide(db, { ...booking, id: 'r10', riderId: daniella.id });

    expect((await listRides(db, demoId))[0].id).toBe('r9');
    expect((await listRides(db, daniella.id)).map((ride) => ride.id)).toEqual(['r10']);
  });

  it('cancels a ride for its own rider and reports that it changed', async () => {
    const db = await openDatabase();
    await insertRide(db, booking);

    expect(await updateRideStatus(db, booking.id, demoId, 'Cancelled')).toBe(true);
    expect((await listRides(await openDatabase(), demoId)).find((ride) => ride.id === booking.id)?.status).toBe('Cancelled');
  });

  it("leaves another rider's ride alone", async () => {
    const db = await addDaniella();
    await insertRide(db, booking);

    expect(await updateRideStatus(db, booking.id, daniella.id, 'Cancelled')).toBe(false);
    expect((await listRides(db, demoId)).find((ride) => ride.id === booking.id)?.status).toBe('Scheduled');
  });

  it('refuses a ride for a rider who does not exist', async () => {
    const db = await openDatabase();
    await expect(insertRide(db, { ...booking, riderId: 'ghost' })).rejects.toThrow();
  });
});

describe('saved places', () => {
  it('keeps a new place after the app restarts, in the order they were added', async () => {
    await insertPlace(await openDatabase(), gym);

    expect((await listPlaces(await openDatabase(), demoId)).map((place) => place.label)).toEqual([
      'Home',
      'University',
      'Gym',
    ]);
  });

  it('removes a place for its owner only', async () => {
    const db = await addDaniella();
    await insertPlace(db, gym);

    expect(await deletePlace(db, gym.id, daniella.id)).toBe(false);
    expect(await listPlaces(db, demoId)).toContainEqual(gym);

    expect(await deletePlace(db, gym.id, demoId)).toBe(true);
    expect(await listPlaces(db, demoId)).not.toContainEqual(gym);
  });
});
