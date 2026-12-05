// Gives supabase-js a localStorage on the phone (kept in SQLite), where it saves the signed-in session.
import 'expo-sqlite/localStorage/install';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { AppError } from '../lib/errors';

/**
 * The app's data lives in a Supabase project: accounts in Supabase Auth, and the riders' profiles,
 * rides and saved places in its Postgres database (supabase/migrations). Row level security there
 * makes sure each rider only reads and changes their own rows.
 */
export type Database = SupabaseClient;

export function hasDatabaseConfig(): boolean {
  return Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

/** Connects to the Supabase project named in .env. Throws when the build has no project address. */
export function openDatabase(): Database {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new AppError('backend/not-configured', 'This build is not connected to the Ober server.');
  }

  const db = createClient(url, key, {
    auth: {
      storage: globalThis.localStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  // Refresh the sign-in token only while the app is on screen, as the Supabase docs recommend.
  AppState.addEventListener('change', (state) => {
    if (state === 'active') db.auth.startAutoRefresh();
    else db.auth.stopAutoRefresh();
  });

  return db;
}
