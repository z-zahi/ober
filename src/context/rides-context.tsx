import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { insertRide, listRides, updateRideStatus } from '../data/rides-repository';
import { rideOptions } from '../features/bookings/ride-options';
import { canCancel, validateSchedule } from '../features/bookings/schedule';
import { validateTrip } from '../features/bookings/trip';
import type { NewRide, Ride } from '../features/bookings/types';
import { storageFailure } from '../lib/errors';
import { newId } from '../lib/format';
import { useAuth } from './auth-context';
import { useDatabase } from './database-context';

type BookResult = { ride: Ride; error?: undefined } | { ride?: undefined; error: string };

type RidesContextType = {
  /** Rides of the signed-in user, newest booking first. */
  rides: Ride[];
  /** True from signing in until the rider's rides have been read from the database. */
  loading: boolean;
  /** Set when the rides could not be read; reload() tries again. */
  loadError: string | null;
  reload: () => void;
  addRide: (ride: NewRide) => Promise<BookResult>;
  cancelRide: (id: string) => Promise<string | null>;
  getRide: (id: string) => Ride | undefined;
};

const RidesContext = createContext<RidesContextType | undefined>(undefined);

const NOT_CANCELLABLE = 'This ride can no longer be cancelled.';

export function RidesProvider({ children }: { children: ReactNode }) {
  const db = useDatabase();
  const { user } = useAuth();
  const userId = user?.id ?? null;

  // What was last read from the database, and for which rider.
  const [loaded, setLoaded] = useState<{ riderId: string | null; rides: Ride[] }>({ riderId: null, rides: [] });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    listRides(db, userId)
      .then((rides) => {
        if (!active) return;
        setLoaded({ riderId: userId, rides });
        setLoadError(null);
      })
      .catch((error) => {
        storageFailure(error);
        if (active) setLoadError('We could not load your trips. Please try again.');
      });
    return () => {
      active = false;
    };
  }, [db, userId, reloads]);

  // Never show one rider's trips to another, not even in the moment between signing in and loading.
  const rides = loaded.riderId === userId ? loaded.rides : [];
  const loading = userId !== null && loaded.riderId !== userId && loadError === null;

  const addRide = async (input: NewRide): Promise<BookResult> => {
    if (!user) return { error: 'Sign in to book a ride.' };

    const option = rideOptions.find((item) => item.name === input.carType);
    if (!option) return { error: 'Choose one of the ride options.' };

    const invalid = validateTrip(input.pickup, input.destination) ?? validateSchedule(new Date(input.scheduledAt));
    if (invalid) return { error: invalid };

    const ride: Ride = {
      ...input,
      pickup: input.pickup.trim(),
      destination: input.destination.trim(),
      // The fare always comes from the ride option, never from what a screen sends.
      price: option.price,
      id: newId(),
      riderId: user.id,
      bookedAt: new Date().toISOString(),
      status: 'Scheduled',
    };

    try {
      await insertRide(db, ride);
    } catch (error) {
      return { error: storageFailure(error) };
    }
    setLoaded((current) => ({ ...current, rides: [ride, ...current.rides] }));
    return { ride };
  };

  const cancelRide = async (id: string) => {
    const ride = rides.find((item) => item.id === id);
    if (!user || !ride || !canCancel(ride)) return NOT_CANCELLABLE;

    try {
      if (!(await updateRideStatus(db, id, user.id, 'Cancelled'))) return NOT_CANCELLABLE;
    } catch (error) {
      return storageFailure(error);
    }
    setLoaded((current) => ({
      ...current,
      rides: current.rides.map((item) => (item.id === id ? { ...item, status: 'Cancelled' } : item)),
    }));
    return null;
  };

  return (
    <RidesContext.Provider
      value={{
        rides,
        loading,
        loadError,
        reload: () => setReloads((count) => count + 1),
        addRide,
        cancelRide,
        getRide: (id) => rides.find((ride) => ride.id === id),
      }}>
      {children}
    </RidesContext.Provider>
  );
}

export function useRides() {
  const context = useContext(RidesContext);

  if (!context) {
    throw new Error('useRides must be used inside RidesProvider');
  }

  return context;
}
