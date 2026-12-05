import { resetBackend } from './__mocks__/@supabase/supabase-js';

// Every test starts from a fresh copy of the Supabase project (the demo account and its data),
// signed out, with the project address set and no Google Maps key.
beforeEach(() => {
  resetBackend();
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
  delete process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
});
