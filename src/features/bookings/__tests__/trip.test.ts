import { tripErrors, validateTrip } from '../trip';

describe('tripErrors', () => {
  it('accepts a pickup and a different destination', () => {
    expect(tripErrors('Madinaty Gate 1', 'Smart Village')).toEqual({});
    expect(validateTrip('Madinaty Gate 1', 'Smart Village')).toBeNull();
  });

  it('asks for whichever address is missing', () => {
    expect(tripErrors('  ', 'Smart Village')).toEqual({ pickup: 'Enter where to pick you up.' });
    expect(tripErrors('Madinaty Gate 1', '')).toEqual({ destination: 'Enter where you are going.' });
    expect(Object.keys(tripErrors('', ''))).toEqual(['pickup', 'destination']);
  });

  it('refuses a trip that ends where it starts, ignoring case and spaces', () => {
    expect(tripErrors('Madinaty Gate 1', '  madinaty gate 1 ')).toEqual({
      destination: 'Pickup and destination cannot be the same place.',
    });
  });

  it('refuses an address that is too short to find', () => {
    expect(tripErrors('A', 'Smart Village')).toEqual({ pickup: 'Enter a fuller pickup address.' });
    expect(tripErrors('Madinaty Gate 1', 'B')).toEqual({ destination: 'Enter a fuller destination address.' });
  });

  it('gives the first problem as one message for the booking', () => {
    expect(validateTrip('', '')).toBe('Enter where to pick you up.');
  });
});
