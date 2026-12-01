import { firstError, type FieldErrors } from '../../lib/form-errors';

const MIN_ADDRESS_LENGTH = 3;

/** Checks the two addresses of the Home form. Returns one message per field that needs fixing. */
export function tripErrors(pickup: string, destination: string): FieldErrors<'pickup' | 'destination'> {
  const errors: FieldErrors<'pickup' | 'destination'> = {};
  const from = pickup.trim();
  const to = destination.trim();

  if (!from) errors.pickup = 'Enter where to pick you up.';
  else if (from.length < MIN_ADDRESS_LENGTH) errors.pickup = 'Enter a fuller pickup address.';

  if (!to) errors.destination = 'Enter where you are going.';
  else if (to.length < MIN_ADDRESS_LENGTH) errors.destination = 'Enter a fuller destination address.';
  else if (from.toLowerCase() === to.toLowerCase()) {
    errors.destination = 'Pickup and destination cannot be the same place.';
  }

  return errors;
}

export function validateTrip(pickup: string, destination: string): string | null {
  return firstError(tripErrors(pickup, destination));
}
