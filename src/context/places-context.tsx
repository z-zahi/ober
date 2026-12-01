import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { deletePlace, insertPlace, listPlaces } from '../data/places-repository';
import type { SavedPlace } from '../features/account/types';
import { validatePlace } from '../features/account/validation';
import { storageFailure } from '../lib/errors';
import { newId } from '../lib/format';
import { useAuth } from './auth-context';
import { useDatabase } from './database-context';

type PlacesContextType = {
  /** Saved places of the signed-in user, in the order they were added. */
  places: SavedPlace[];
  /** Set when the places could not be read; reload() tries again. */
  loadError: string | null;
  reload: () => void;
  /** Each action resolves to an error message for the screen to show, or to null on success. */
  addPlace: (label: string, address: string) => Promise<string | null>;
  removePlace: (id: string) => Promise<string | null>;
};

const PlacesContext = createContext<PlacesContextType | undefined>(undefined);

export function PlacesProvider({ children }: { children: ReactNode }) {
  const db = useDatabase();
  const { user } = useAuth();
  const userId = user?.id ?? null;

  // What was last read from the database, and for which rider.
  const [loaded, setLoaded] = useState<{ userId: string | null; places: SavedPlace[] }>({ userId: null, places: [] });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    listPlaces(db, userId)
      .then((places) => {
        if (!active) return;
        setLoaded({ userId, places });
        setLoadError(null);
      })
      .catch((error) => {
        storageFailure(error);
        if (active) setLoadError('We could not load your saved places. Please try again.');
      });
    return () => {
      active = false;
    };
  }, [db, userId, reloads]);

  const places = loaded.userId === userId ? loaded.places : [];

  const addPlace = async (label: string, address: string) => {
    if (!user) return 'Sign in to save places.';
    const invalid = validatePlace(label, address, places);
    if (invalid) return invalid;

    const place: SavedPlace = { id: newId(), userId: user.id, label: label.trim(), address: address.trim() };
    try {
      await insertPlace(db, place);
    } catch (error) {
      return storageFailure(error);
    }
    setLoaded((current) => ({ ...current, places: [...current.places, place] }));
    return null;
  };

  const removePlace = async (id: string) => {
    if (!user) return 'Sign in to change your saved places.';
    try {
      // The repository only deletes a place that belongs to this rider.
      await deletePlace(db, id, user.id);
    } catch (error) {
      return storageFailure(error);
    }
    setLoaded((current) => ({ ...current, places: current.places.filter((place) => place.id !== id) }));
    return null;
  };

  return (
    <PlacesContext.Provider
      value={{ places, loadError, reload: () => setReloads((count) => count + 1), addPlace, removePlace }}>
      {children}
    </PlacesContext.Provider>
  );
}

export function usePlaces() {
  const context = useContext(PlacesContext);

  if (!context) {
    throw new Error('usePlaces must be used inside PlacesProvider');
  }

  return context;
}
