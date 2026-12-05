import { createContext, useContext, useState, type ReactNode } from 'react';

import { ErrorState } from '../components/ErrorState';
import { openDatabase, type Database } from '../data/database';

const DatabaseContext = createContext<Database | undefined>(undefined);

/**
 * Connects to the Supabase project once and hands the connection to the other providers.
 * A build without the project address in .env shows an explanation instead of the app.
 */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [db] = useState<Database | null>(() => {
    try {
      return openDatabase();
    } catch (error) {
      console.warn('[ober] could not connect to Supabase', error);
      return null;
    }
  });

  if (!db) {
    return (
      <ErrorState
        fullScreen
        title="Ober is not connected to its server"
        message="This build has no Supabase address. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env and start the app again."
      />
    );
  }

  return <DatabaseContext.Provider value={db}>{children}</DatabaseContext.Provider>;
}

export function useDatabase(): Database {
  const context = useContext(DatabaseContext);

  if (!context) {
    throw new Error('useDatabase must be used inside DatabaseProvider');
  }

  return context;
}
