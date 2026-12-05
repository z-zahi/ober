import type { PaymentMethod } from '../features/account/types';
import type { Ride, RideStatus } from '../features/bookings/types';
import type { Database } from './database';

/** What the app sends for a new ride. Supabase adds the id, the rider, the booking time and the status. */
export type RideInput = Pick<Ride, 'pickup' | 'destination' | 'carType' | 'price' | 'paymentMethod' | 'scheduledAt'>;

type RideRow = {
  id: string;
  rider_id: string;
  pickup: string;
  destination: string;
  car_type: string;
  price: number;
  payment_method: PaymentMethod;
  booked_at: string;
  scheduled_at: string;
  status: RideStatus;
};

/** Postgres answers times as "2026-12-05 09:30:00+00"; the app works with ISO strings. */
const iso = (time: string) => new Date(time).toISOString();

function toRide(row: RideRow): Ride {
  return {
    id: row.id,
    riderId: row.rider_id,
    pickup: row.pickup,
    destination: row.destination,
    carType: row.car_type,
    price: row.price,
    paymentMethod: row.payment_method,
    bookedAt: iso(row.booked_at),
    scheduledAt: iso(row.scheduled_at),
    status: row.status,
  };
}

/** The rider's rides, newest booking first. Row level security returns only the signed-in rider's. */
export async function listRides(db: Database, riderId: string): Promise<Ride[]> {
  const { data, error } = await db
    .from('rides')
    .select('*')
    .eq('rider_id', riderId)
    .order('booked_at', { ascending: false });
  if (error) throw error;
  return (data as RideRow[]).map(toRide);
}

/** Books a ride for the signed-in rider and returns it as saved. */
export async function insertRide(db: Database, ride: RideInput): Promise<Ride> {
  const { data, error } = await db
    .from('rides')
    .insert({
      pickup: ride.pickup,
      destination: ride.destination,
      car_type: ride.carType,
      price: ride.price,
      payment_method: ride.paymentMethod,
      scheduled_at: ride.scheduledAt,
    })
    .select()
    .single();
  if (error) throw error;
  return toRide(data as RideRow);
}

/** Changes the status of a ride that belongs to `riderId`. Returns false when no such ride exists. */
export async function updateRideStatus(db: Database, id: string, riderId: string, status: RideStatus): Promise<boolean> {
  const { data, error } = await db.from('rides').update({ status }).eq('id', id).eq('rider_id', riderId).select('id');
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}
