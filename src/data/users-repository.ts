import type { PaymentMethod, SignUpInput, User } from '../features/account/types';
import type { Database } from './database';

/**
 * Accounts are Supabase Auth users: Supabase stores the password (as a bcrypt hash) and the
 * signed-in session. The rider's details are their row in the `profiles` table, which a trigger
 * creates at sign-up. Expected answers (wrong password, email already used) come back as values;
 * anything else, such as no connection, is thrown for the provider to turn into a message.
 */
type ProfileRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  payment_method: PaymentMethod;
  photo: string | null;
};

function toUser(row: ProfileRow): User {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    paymentMethod: row.payment_method,
    photo: row.photo,
  };
}

async function loadProfile(db: Database, id: string): Promise<User> {
  const { data, error } = await db.from('profiles').select('*').eq('id', id).single();
  if (error) throw error;
  return toUser(data as ProfileRow);
}

/** The rider whose session was saved on the phone, so the app opens signed in; null if none. */
export async function restoreSession(db: Database): Promise<User | null> {
  const { data, error } = await db.auth.getSession();
  if (error) throw error;
  const id = data.session?.user.id;
  return id ? loadProfile(db, id) : null;
}

/** Signs in, or answers null when the email or the password is wrong. */
export async function signInAccount(db: Database, email: string, password: string): Promise<User | null> {
  const { data, error } = await db.auth.signInWithPassword({ email: email.trim(), password });
  if (error?.code === 'invalid_credentials') return null;
  if (error) throw error;
  return loadProfile(db, data.user.id);
}

/** Creates the account and signs it in, or answers 'taken' when the email already has an account. */
export async function signUpAccount(db: Database, input: SignUpInput): Promise<User | 'taken'> {
  const { data, error } = await db.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    // The profile trigger reads these.
    options: { data: { full_name: input.fullName.trim(), phone: input.phone.trim() } },
  });
  if (error?.code === 'user_already_exists') return 'taken';
  if (error) throw error;
  if (!data.session || !data.user) {
    // Happens when the project asks new users to confirm their email first; Ober turns that off.
    throw new Error('Supabase created the account without signing it in. Turn off "Confirm email".');
  }
  return loadProfile(db, data.user.id);
}

/** Forgets the session on this phone. 'local' works offline too. */
export async function signOutAccount(db: Database): Promise<void> {
  const { error } = await db.auth.signOut({ scope: 'local' });
  if (error) throw error;
}

/** Saves the details the rider can change; the email changes through changeEmail(). */
export async function saveProfile(db: Database, user: User): Promise<void> {
  const { data, error } = await db
    .from('profiles')
    .update({ full_name: user.fullName, phone: user.phone, payment_method: user.paymentMethod, photo: user.photo })
    .eq('id', user.id)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('The profile was not found.');
}

/**
 * Asks Supabase to change the sign-in email. Supabase first emails a confirmation link and keeps
 * the old address until the rider opens it ('confirm'); a trigger then copies the new address to
 * the profile. 'changed' is for a project that skips the link, 'taken' when another account has it.
 */
export async function changeEmail(db: Database, email: string): Promise<'taken' | 'confirm' | 'changed'> {
  const wanted = email.trim().toLowerCase();
  const { data, error } = await db.auth.updateUser({ email: wanted });
  if (error?.code === 'email_exists') return 'taken';
  if (error) throw error;
  return data.user?.email === wanted ? 'changed' : 'confirm';
}
