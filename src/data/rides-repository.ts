import type { PaymentMethod } from '../features/account/types';
import type { Ride, RideStatus } from '../features/bookings/types';
import type { Database } from './database';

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

function toRide(row: RideRow): Ride {
  return {
    id: row.id,
    riderId: row.rider_id,
    pickup: row.pickup,
    destination: row.destination,
    carType: row.car_type,
    price: row.price,
    paymentMethod: row.payment_method,
    bookedAt: row.booked_at,
    scheduledAt: row.scheduled_at,
    status: row.status,
  };
}

/** The rider's rides, newest booking first. */
export async function listRides(db: Database, riderId: string): Promise<Ride[]> {
  const rows = await db.getAllAsync<RideRow>('SELECT * FROM rides WHERE rider_id = ? ORDER BY booked_at DESC', riderId);
  return rows.map(toRide);
}

export async function insertRide(db: Database, ride: Ride): Promise<void> {
  await db.runAsync(
    `INSERT INTO rides (id, rider_id, pickup, destination, car_type, price, payment_method, booked_at, scheduled_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ride.id,
    ride.riderId,
    ride.pickup,
    ride.destination,
    ride.carType,
    ride.price,
    ride.paymentMethod,
    ride.bookedAt,
    ride.scheduledAt,
    ride.status
  );
}

/** Changes the status of a ride that belongs to `riderId`. Returns false when no such ride exists. */
export async function updateRideStatus(db: Database, id: string, riderId: string, status: RideStatus): Promise<boolean> {
  const result = await db.runAsync('UPDATE rides SET status = ? WHERE id = ? AND rider_id = ?', status, id, riderId);
  return result.changes > 0;
}
