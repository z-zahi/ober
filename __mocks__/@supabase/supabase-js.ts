/// <reference types="node" />
/**
 * Jest stand-in for @supabase/supabase-js. The tests cannot use the real project (no network, and they
 * must not change real data), so this keeps an in-memory copy of it with the same rules as
 * supabase/migrations: emails are stored in lower case, a profile is created with every account,
 * each rider only sees and changes their own rows (row level security), only some columns may be
 * written, and the fare must match the ride option. scripts/check-supabase.ts checks the same rules
 * against the real project.
 *
 * Like the phone keeps its session, the backend lives on globalThis and survives the app being
 * "closed and opened" inside a test; jest.setup.ts resets it before every test.
 */
import { randomUUID } from 'node:crypto';

import { demoAccount, demoPlaces, demoRides } from '../../src/features/demo-data';

type Row = Record<string, unknown>;
type Table = 'profiles' | 'rides' | 'saved_places';
type AuthUser = { id: string; email: string; password: string; newEmail?: string };
type Backend = { users: AuthUser[]; tables: Record<Table, Row[]>; sessionUserId: string | null; failures: number };

const store = globalThis as { oberTestBackend?: Backend };

function backend(): Backend {
  return (store.oberTestBackend ??= seededBackend());
}

const OWNER: Record<Table, string> = { profiles: 'id', rides: 'rider_id', saved_places: 'user_id' };
// The column privileges granted to signed-in riders in the migration.
const INSERTABLE: Record<Table, string[]> = {
  profiles: [],
  rides: ['pickup', 'destination', 'car_type', 'price', 'payment_method', 'scheduled_at'],
  saved_places: ['label', 'address'],
};
const UPDATABLE: Record<Table, string[]> = {
  profiles: ['full_name', 'phone', 'payment_method', 'photo'],
  rides: ['status'],
  saved_places: [],
};
const DELETABLE: Table[] = ['saved_places'];
const FARES: Record<string, number> = { OberX: 120, OberXL: 200 };

const NETWORK_ERROR = { message: 'TypeError: Network request failed', code: '', details: '', hint: '' };
const denied = (table: string) => ({ message: `permission denied for table ${table}`, code: '42501' });
const authError = (code: string, message: string, status = 400) => ({ name: 'AuthApiError', code, message, status });

function seededBackend(): Backend {
  const fresh: Backend = { users: [], tables: { profiles: [], rides: [], saved_places: [] }, sessionUserId: null, failures: 0 };
  const demo = createUser(fresh, demoAccount.email, demoAccount.password, {
    full_name: demoAccount.fullName,
    phone: demoAccount.phone,
  });
  for (const ride of demoRides()) {
    fresh.tables.rides.push({
      id: randomUUID(),
      rider_id: demo.id,
      pickup: ride.pickup,
      destination: ride.destination,
      car_type: ride.carType,
      price: ride.price,
      payment_method: ride.paymentMethod,
      booked_at: ride.bookedAt,
      scheduled_at: ride.scheduledAt,
      status: ride.status,
    });
  }
  for (const place of demoPlaces) {
    fresh.tables.saved_places.push({ id: randomUUID(), user_id: demo.id, ...place, created_at: new Date().toISOString() });
  }
  return fresh;
}

/** Supabase Auth plus the trigger that creates the profile. */
function createUser(target: Backend, email: string, password: string, metadata: Record<string, string>): AuthUser {
  const user = { id: randomUUID(), email: email.trim().toLowerCase(), password };
  target.users.push(user);
  target.tables.profiles.push({
    id: user.id,
    full_name: metadata.full_name ?? '',
    email: user.email,
    phone: metadata.phone ?? '',
    payment_method: 'Cash',
    photo: null,
  });
  return user;
}

/** Wipes everything and starts again from the demo account, like a fresh project after the seed. */
export function resetBackend(): void {
  store.oberTestBackend = seededBackend();
}

/** Makes the next request to Supabase fail as it does without a connection. */
export function failNextRequest(): void {
  backend().failures += 1;
}

/** What opening the email-change link does: the new address replaces the old one, and the trigger copies it to the profile. */
export function confirmEmailChange(email: string): void {
  const user = backend().users.find((item) => item.newEmail === email);
  if (!user) throw new Error(`No pending email change to ${email}`);
  user.email = email;
  delete user.newEmail;
  const profile = backend().tables.profiles.find((row) => row.id === user.id);
  if (profile) profile.email = email;
}

/** Every row of a table, ignoring row level security, as the Supabase dashboard shows them. */
export function tableRows(table: Table): Row[] {
  return backend().tables[table].map((row) => ({ ...row }));
}

function takeFailure(): boolean {
  const current = backend();
  if (current.failures === 0) return false;
  current.failures -= 1;
  return true;
}

type Result = { data: unknown; error: unknown };

class Query implements PromiseLike<Result> {
  private action: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private values: Row = {};
  private returning = false;
  private filters: [string, unknown][] = [];
  private ordering: { column: string; ascending: boolean } | null = null;
  private one: 'single' | 'maybe' | null = null;

  constructor(private readonly table: Table) {}

  select() {
    if (this.action !== 'select') this.returning = true;
    return this;
  }
  insert(values: Row) {
    this.action = 'insert';
    this.values = values;
    return this;
  }
  update(values: Row) {
    this.action = 'update';
    this.values = values;
    return this;
  }
  delete() {
    this.action = 'delete';
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push([column, value]);
    return this;
  }
  order(column: string, options: { ascending?: boolean } = {}) {
    this.ordering = { column, ascending: options.ascending ?? true };
    return this;
  }
  single() {
    this.one = 'single';
    return this;
  }
  maybeSingle() {
    this.one = 'maybe';
    return this;
  }

  then<A = Result, B = never>(
    onFulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null
  ): Promise<A | B> {
    return Promise.resolve()
      .then(() => this.execute())
      .then(onFulfilled, onRejected);
  }

  private execute(): Result {
    if (takeFailure()) return { data: null, error: NETWORK_ERROR };
    const current = backend();
    const uid = current.sessionUserId;
    if (!uid) return { data: null, error: denied(this.table) };

    const rows = current.tables[this.table];
    // Row level security: only the signed-in rider's rows exist for this request.
    const visible = rows.filter((row) => row[OWNER[this.table]] === uid);
    const matching = visible.filter((row) => this.filters.every(([column, value]) => row[column] === value));

    if (this.action === 'insert') {
      if (!Object.keys(this.values).every((column) => INSERTABLE[this.table].includes(column))) {
        return { data: null, error: denied(this.table) };
      }
      const row = this.withDefaults({ ...this.values, [OWNER[this.table]]: uid });
      if (this.table === 'rides' && FARES[row.car_type as string] !== row.price) {
        return {
          data: null,
          error: { message: 'new row for relation "rides" violates check constraint "fare_matches_option"', code: '23514' },
        };
      }
      rows.push(row);
      return this.answer([row]);
    }

    if (this.action === 'update') {
      if (!Object.keys(this.values).every((column) => UPDATABLE[this.table].includes(column))) {
        return { data: null, error: denied(this.table) };
      }
      for (const row of matching) Object.assign(row, this.values);
      return this.answer(matching);
    }

    if (this.action === 'delete') {
      if (!DELETABLE.includes(this.table)) return { data: null, error: denied(this.table) };
      current.tables[this.table] = rows.filter((row) => !matching.includes(row));
      return this.answer(matching);
    }

    const sorted = [...matching];
    if (this.ordering) {
      const { column, ascending } = this.ordering;
      sorted.sort((a, b) => String(a[column]).localeCompare(String(b[column])) * (ascending ? 1 : -1));
    }
    this.returning = true;
    return this.answer(sorted);
  }

  private withDefaults(row: Row): Row {
    const now = new Date().toISOString();
    if (this.table === 'rides') return { id: randomUUID(), booked_at: now, status: 'Scheduled', ...row };
    if (this.table === 'saved_places') return { id: randomUUID(), created_at: now, ...row };
    return row;
  }

  private answer(rows: Row[]): Result {
    const copies = rows.map((row) => ({ ...row }));
    if (this.one === 'single') {
      return copies.length === 1
        ? { data: copies[0], error: null }
        : { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } };
    }
    if (this.one === 'maybe') return { data: copies[0] ?? null, error: null };
    return { data: this.returning ? copies : null, error: null };
  }
}

function sessionFor(user: AuthUser) {
  const publicUser = { id: user.id, email: user.email };
  return { user: publicUser, session: { access_token: `token-${user.id}`, user: publicUser } };
}

const auth = {
  async signUp({ email, password, options }: { email: string; password: string; options?: { data?: Record<string, string> } }) {
    if (takeFailure()) return { data: { user: null, session: null }, error: { name: 'AuthRetryableFetchError', message: 'Network request failed', status: 0 } };
    const current = backend();
    const normalized = email.trim().toLowerCase();
    if (password.length < 6) return { data: { user: null, session: null }, error: authError('weak_password', 'Password should be at least 6 characters.', 422) };
    if (current.users.some((user) => user.email === normalized)) {
      return { data: { user: null, session: null }, error: authError('user_already_exists', 'User already registered', 422) };
    }
    const user = createUser(current, normalized, password, options?.data ?? {});
    current.sessionUserId = user.id;
    return { data: sessionFor(user), error: null };
  },

  async signInWithPassword({ email, password }: { email: string; password: string }) {
    if (takeFailure()) return { data: { user: null, session: null }, error: { name: 'AuthRetryableFetchError', message: 'Network request failed', status: 0 } };
    const current = backend();
    const user = current.users.find((item) => item.email === email.trim().toLowerCase() && item.password === password);
    if (!user) return { data: { user: null, session: null }, error: authError('invalid_credentials', 'Invalid login credentials') };
    current.sessionUserId = user.id;
    return { data: sessionFor(user), error: null };
  },

  async signOut() {
    backend().sessionUserId = null;
    return { error: null };
  },

  async getSession() {
    const current = backend();
    const user = current.users.find((item) => item.id === current.sessionUserId);
    return { data: { session: user ? sessionFor(user).session : null }, error: null };
  },

  async updateUser({ email }: { email?: string }) {
    if (takeFailure()) return { data: { user: null }, error: { name: 'AuthRetryableFetchError', message: 'Network request failed', status: 0 } };
    const current = backend();
    const user = current.users.find((item) => item.id === current.sessionUserId);
    if (!user) return { data: { user: null }, error: authError('session_not_found', 'Auth session missing!', 401) };
    if (email !== undefined) {
      const normalized = email.trim().toLowerCase();
      if (current.users.some((item) => item.email === normalized && item.id !== user.id)) {
        return { data: { user: null }, error: authError('email_exists', 'A user with this email address has already been registered', 422) };
      }
      // Like the real project: the address only changes once the link Supabase emails is opened.
      if (normalized !== user.email) user.newEmail = normalized;
    }
    return { data: { user: { id: user.id, email: user.email, new_email: user.newEmail } }, error: null };
  },

  startAutoRefresh() {},
  stopAutoRefresh() {},
};

export function createClient() {
  return { from: (table: Table) => new Query(table), auth };
}

export type SupabaseClient = ReturnType<typeof createClient>;
