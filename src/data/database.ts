import * as SQLite from 'expo-sqlite';

import { demoAccount, demoPlaces, demoRides } from '../features/demo-data';
import { createCredentials } from './passwords';
import { insertPlace } from './places-repository';
import { insertRide } from './rides-repository';
import { insertAccount } from './users-repository';

export type Database = SQLite.SQLiteDatabase;

export const DATABASE_NAME = 'ober.db';

/** Raise this and add a step to migrate() whenever a table changes. */
const SCHEMA_VERSION = 1;

const CREATE_TABLES = `
CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone TEXT NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash', 'Card', 'Wallet')),
  photo TEXT,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL
);

CREATE TABLE rides (
  id TEXT PRIMARY KEY NOT NULL,
  rider_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  pickup TEXT NOT NULL,
  destination TEXT NOT NULL,
  car_type TEXT NOT NULL,
  price INTEGER NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash', 'Card', 'Wallet')),
  booked_at TEXT NOT NULL,
  scheduled_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Scheduled', 'Completed', 'Cancelled'))
);
CREATE INDEX rides_by_rider ON rides (rider_id, booked_at);

CREATE TABLE saved_places (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  address TEXT NOT NULL
);

-- One row at most: the rider who is signed in on this device.
CREATE TABLE session (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE
);
`;

/** Opens the database file on the device and creates its tables the first time. */
export async function openDatabase(): Promise<Database> {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  await migrate(db);
  return db;
}

async function migrate(db: Database): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((row?.user_version ?? 0) >= SCHEMA_VERSION) return;

  const demoCredentials = await createCredentials(demoAccount.password);

  // One transaction: a failure half-way leaves no tables behind, so the next launch starts clean.
  await db.withTransactionAsync(async () => {
    await db.execAsync(CREATE_TABLES);
    await insertAccount(db, { user: demoAccount.user, ...demoCredentials });
    for (const place of demoPlaces) await insertPlace(db, place);
    for (const ride of demoRides()) await insertRide(db, ride);
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}
