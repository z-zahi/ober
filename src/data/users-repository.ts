import type { PaymentMethod, User } from '../features/account/types';
import type { Database } from './database';
import type { Credentials } from './passwords';

export type Account = { user: User } & Credentials;

type UserRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  payment_method: PaymentMethod;
  photo: string | null;
  password_salt: string;
  password_hash: string;
};

function toUser(row: UserRow): User {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    paymentMethod: row.payment_method,
    photo: row.photo,
  };
}

/** The email column is case-insensitive, so Ali@ober.app and ali@ober.app are the same account. */
export async function findAccountByEmail(db: Database, email: string): Promise<Account | null> {
  const row = await db.getFirstAsync<UserRow>('SELECT * FROM users WHERE email = ?', email.trim());
  return row ? { user: toUser(row), passwordSalt: row.password_salt, passwordHash: row.password_hash } : null;
}

export async function findUserById(db: Database, id: string): Promise<User | null> {
  const row = await db.getFirstAsync<UserRow>('SELECT * FROM users WHERE id = ?', id);
  return row ? toUser(row) : null;
}

/** True when an account other than `exceptUserId` already uses this email. */
export async function isEmailTaken(db: Database, email: string, exceptUserId = ''): Promise<boolean> {
  const row = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM users WHERE email = ? AND id <> ?',
    email.trim(),
    exceptUserId
  );
  return row !== null;
}

export async function insertAccount(db: Database, { user, passwordSalt, passwordHash }: Account): Promise<void> {
  await db.runAsync(
    `INSERT INTO users (id, full_name, email, phone, payment_method, photo, password_salt, password_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    user.id,
    user.fullName,
    user.email,
    user.phone,
    user.paymentMethod,
    user.photo,
    passwordSalt,
    passwordHash
  );
}

export async function updateUser(db: Database, user: User): Promise<void> {
  await db.runAsync(
    'UPDATE users SET full_name = ?, email = ?, phone = ?, payment_method = ?, photo = ? WHERE id = ?',
    user.fullName,
    user.email,
    user.phone,
    user.paymentMethod,
    user.photo,
    user.id
  );
}

/** The id of the rider who is signed in on this device, kept so the app opens signed in next time. */
export async function loadSessionUserId(db: Database): Promise<string | null> {
  const row = await db.getFirstAsync<{ user_id: string }>('SELECT user_id FROM session WHERE id = 1');
  return row?.user_id ?? null;
}

export async function saveSessionUserId(db: Database, userId: string | null): Promise<void> {
  if (userId === null) await db.runAsync('DELETE FROM session');
  else await db.runAsync('INSERT OR REPLACE INTO session (id, user_id) VALUES (1, ?)', userId);
}
