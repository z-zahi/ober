import type { SavedPlace } from '../types';
import {
  placeErrors,
  profileErrors,
  signInErrors,
  signUpErrors,
  validatePlace,
  validateProfile,
  validateSignIn,
  validateSignUp,
} from '../validation';

const valid = { fullName: 'Ali Zahi', email: 'ali@ober.app', phone: '+20 1001234567' };

describe('validateProfile', () => {
  it('accepts a complete profile', () => {
    expect(validateProfile(valid)).toBeNull();
  });

  it('accepts a local phone number', () => {
    expect(validateProfile({ ...valid, phone: '01001234567' })).toBeNull();
  });

  it('rejects a missing name', () => {
    expect(validateProfile({ ...valid, fullName: ' ' })).toBe('Enter your full name.');
  });

  it('rejects a malformed email', () => {
    expect(validateProfile({ ...valid, email: 'ali@ober' })).toBe('Enter a valid email address.');
  });

  it('rejects a short phone number', () => {
    expect(validateProfile({ ...valid, phone: '12345' })).toMatch(/phone number/);
  });

  it('accepts a phone number written with brackets and dashes', () => {
    expect(validateProfile({ ...valid, phone: '(010) 0123-4567' })).toBeNull();
  });

  it('rejects a phone number with letters or too many digits', () => {
    expect(validateProfile({ ...valid, phone: '0100123456a' })).toMatch(/phone number/);
    expect(validateProfile({ ...valid, phone: '+2010012345678901' })).toMatch(/phone number/);
  });

  it('rejects a one-letter name', () => {
    expect(validateProfile({ ...valid, fullName: 'A' })).toBe('Enter your full name.');
  });
});

describe('sign in and sign up', () => {
  it('requires a password on sign in', () => {
    expect(validateSignIn('ali@ober.app', '')).toBe('Enter your password.');
  });

  it('rejects a malformed email on sign in', () => {
    expect(validateSignIn('ali', 'ober123')).toBe('Enter a valid email address.');
  });

  it('requires six characters for a new password', () => {
    expect(validateSignUp({ ...valid, password: '12345' })).toMatch(/6 characters/);
    expect(validateSignUp({ ...valid, password: '123456' })).toBeNull();
  });

  it('reports a profile problem before a password problem', () => {
    expect(validateSignUp({ ...valid, email: 'ali', password: '' })).toBe('Enter a valid email address.');
  });
});

describe('validatePlace', () => {
  const existing: SavedPlace[] = [{ id: 'p1', userId: 'u1', label: 'Home', address: 'Madinaty' }];

  it('accepts a new place', () => {
    expect(validatePlace('Work', 'Smart Village', existing)).toBeNull();
  });

  it('requires a name and an address', () => {
    expect(validatePlace('', 'Smart Village', existing)).not.toBeNull();
    expect(validatePlace('Work', ' ', existing)).not.toBeNull();
  });

  it('rejects a duplicate name regardless of case', () => {
    expect(validatePlace('home', 'Elsewhere', existing)).toBe('You already have a place called home.');
  });

  it('rejects a duplicate name typed with extra spaces', () => {
    expect(validatePlace('  Home  ', 'Elsewhere', existing)).toBe('You already have a place called Home.');
  });

  it('rejects a name made only of spaces', () => {
    expect(validatePlace('   ', 'Smart Village', existing)).toMatch(/Give the place a name/);
  });
});

describe('field errors', () => {
  it('reports nothing for a valid sign-up form', () => {
    expect(signUpErrors({ ...valid, password: 'secret1' })).toEqual({});
  });

  it('reports every invalid sign-up field at once, each with its own message', () => {
    expect(signUpErrors({ fullName: '', email: 'ali@', phone: '123', password: '12' })).toEqual({
      fullName: 'Enter your full name.',
      email: 'Enter a valid email address.',
      phone: 'Enter a valid phone number, for example +20 1001234567.',
      password: 'Password must be at least 6 characters.',
    });
  });

  it('marks only the field that is wrong on the profile form', () => {
    expect(profileErrors({ ...valid, phone: 'abc' })).toEqual({
      phone: 'Enter a valid phone number, for example +20 1001234567.',
    });
  });

  it('asks for the email and the password on an empty sign-in form', () => {
    expect(signInErrors('', '')).toEqual({
      email: 'Enter a valid email address.',
      password: 'Enter your password.',
    });
    expect(signInErrors('ali@ober.app', 'ober123')).toEqual({});
  });

  it('marks the name of a saved place that is missing or already used', () => {
    const existing: SavedPlace[] = [{ id: 'p1', userId: 'u1', label: 'Home', address: 'Madinaty Gate 1' }];

    expect(placeErrors('', '', existing)).toEqual({
      label: 'Give the place a name, for example Home.',
      address: 'Enter the address of the place.',
    });
    expect(placeErrors(' home ', 'Rehab City', existing)).toEqual({ label: 'You already have a place called home.' });
    expect(placeErrors('Gym', 'Golds Gym', existing)).toEqual({});
  });

  it('keeps showing the first problem as the single form message', () => {
    expect(validateSignUp({ fullName: '', email: 'ali@', phone: '123', password: '12' })).toBe('Enter your full name.');
  });
});
