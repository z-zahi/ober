export type PaymentMethod = 'Cash' | 'Card' | 'Wallet';

export type User = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  paymentMethod: PaymentMethod;
  /** File name of the profile photo in the app's documents folder, or null when none is set. */
  photo: string | null;
};

export type SavedPlace = {
  id: string;
  userId: string;
  label: string;
  address: string;
};

export type ProfileInput = Pick<User, 'fullName' | 'email' | 'phone'>;

export type SignUpInput = ProfileInput & { password: string };
