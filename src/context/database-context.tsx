import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { ErrorState } from '../components/ErrorState';
import { LoadingScreen } from '../components/LoadingScreen';
import { openDatabase, type Database } from '../data/database';

const DatabaseContext = createContext<Database | undefined>(undefined);

/**
 * Opens the SQLite database on the device once and hands it to the other providers.
 * The app shows a spinner until it is open, and a Try Again screen if it cannot be opened.
 */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Database | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    openDatabase()
      .then((opened) => {
        if (active) setDb(opened);
      })
      .catch((error) => {
        console.warn('[ober] could not open the database', error);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  function retry() {
    setFailed(false);
    setAttempt((count) => count + 1);
  }

  if (failed) {
    return (
      <ErrorState
        fullScreen
        title="Ober could not open its storage"
        message="Your trips and places are saved on this phone, and we could not read them. Free up some space or restart the app, then try again."
        onRetry={retry}
      />
    );
  }
  if (!db) return <LoadingScreen />;

  return <DatabaseContext.Provider value={db}>{children}</DatabaseContext.Provider>;
}

export function useDatabase(): Database {
  const context = useContext(DatabaseContext);

  if (!context) {
    throw new Error('useDatabase must be used inside DatabaseProvider');
  }

  return context;
}
