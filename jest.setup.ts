import { resetDatabases } from './__mocks__/expo-sqlite';

// Every test starts with an empty device: no database file and no Google Maps key.
beforeEach(() => {
  resetDatabases();
  delete process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
});
