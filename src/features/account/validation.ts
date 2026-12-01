import { firstError, type FieldErrors } from '../../lib/form-errors';
import type { ProfileInput, SavedPlace, SignUpInput } from './types';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?\d{10,15}$/;

const INVALID_EMAIL = 'Enter a valid email address.';

/**
 * Each form has an `…Errors` function that returns one message per invalid field, so the screen can
 * mark every wrong field at once, and a `validate…` function that returns only the first message.
 */
export function profileErrors(input: ProfileInput): FieldErrors<keyof ProfileInput> {
  const errors: FieldErrors<keyof ProfileInput> = {};
  if (input.fullName.trim().length < 2) errors.fullName = 'Enter your full name.';
  if (!EMAIL.test(input.email.trim())) errors.email = INVALID_EMAIL;
  if (!PHONE.test(input.phone.replace(/[\s()-]/g, ''))) {
    errors.phone = 'Enter a valid phone number, for example +20 1001234567.';
  }
  return errors;
}

export function signUpErrors(input: SignUpInput): FieldErrors<keyof SignUpInput> {
  const errors: FieldErrors<keyof SignUpInput> = profileErrors(input);
  const password = validatePassword(input.password);
  if (password) errors.password = password;
  return errors;
}

export function signInErrors(email: string, password: string): FieldErrors<'email' | 'password'> {
  const errors: FieldErrors<'email' | 'password'> = {};
  if (!EMAIL.test(email.trim())) errors.email = INVALID_EMAIL;
  if (!password) errors.password = 'Enter your password.';
  return errors;
}

export function placeErrors(label: string, address: string, existing: SavedPlace[]): FieldErrors<'label' | 'address'> {
  const errors: FieldErrors<'label' | 'address'> = {};
  const name = label.trim();
  if (!name) errors.label = 'Give the place a name, for example Home.';
  if (!address.trim()) errors.address = 'Enter the address of the place.';
  if (name && existing.some((place) => place.label.toLowerCase() === name.toLowerCase())) {
    errors.label = `You already have a place called ${name}.`;
  }
  return errors;
}

export function validateProfile(input: ProfileInput): string | null {
  return firstError(profileErrors(input));
}

export function validateSignUp(input: SignUpInput): string | null {
  return firstError(signUpErrors(input));
}

export function validatePassword(password: string): string | null {
  return password.length < 6 ? 'Password must be at least 6 characters.' : null;
}

export function validateSignIn(email: string, password: string): string | null {
  return firstError(signInErrors(email, password));
}

export function validatePlace(label: string, address: string, existing: SavedPlace[]): string | null {
  return firstError(placeErrors(label, address, existing));
}
