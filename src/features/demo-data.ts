import type { PaymentMethod } from './account/types';
import type { RideStatus } from './bookings/types';

/**
 * The demo account in the Supabase project. Its trips and places are loaded by supabase/seed.sql;
 * the Jest stand-in for Supabase (__mocks__/@supabase/supabase-js.ts) starts with the same data.
 */
export const demoAccount = {
  email: 'ali@ober.app',
  password: 'ober123',
  fullName: 'Ali Zahi',
  phone: '+20 1001234567',
};

const DAY = 24 * 60 * 60 * 1000;

function daysAgo(days: number, hour: number): string {
  const date = new Date(Date.now() - days * DAY);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

export type DemoRide = {
  pickup: string;
  destination: string;
  carType: string;
  price: number;
  paymentMethod: PaymentMethod;
  bookedAt: string;
  scheduledAt: string;
  status: RideStatus;
};

/** The demo rider's three past trips, newest booking first (the same rows as supabase/seed.sql). */
export function demoRides(): DemoRide[] {
  return [
    {
      pickup: 'The British University in Egypt, El Sherouk',
      destination: 'City Stars Mall, Nasr City',
      carType: 'OberX',
      price: 120,
      paymentMethod: 'Cash',
      bookedAt: daysAgo(4, 9),
      scheduledAt: daysAgo(3, 17),
      status: 'Completed',
    },
    {
      pickup: 'Madinaty Gate 1',
      destination: 'Cairo International Airport, Terminal 3',
      carType: 'OberXL',
      price: 200,
      paymentMethod: 'Card',
      bookedAt: daysAgo(6, 20),
      scheduledAt: daysAgo(5, 6),
      status: 'Cancelled',
    },
    {
      pickup: 'Cairo Festival City Mall',
      destination: 'The British University in Egypt, El Sherouk',
      carType: 'OberX',
      price: 120,
      paymentMethod: 'Wallet',
      bookedAt: daysAgo(10, 8),
      scheduledAt: daysAgo(9, 8),
      status: 'Completed',
    },
  ];
}

export const demoPlaces = [
  { label: 'Home', address: 'Madinaty Gate 1' },
  { label: 'University', address: 'The British University in Egypt, El Sherouk' },
];
