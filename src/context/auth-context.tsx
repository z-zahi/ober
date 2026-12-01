import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { LoadingScreen } from '../components/LoadingScreen';
import { createCredentials, passwordMatches } from '../data/passwords';
import {
  findAccountByEmail,
  findUserById,
  insertAccount,
  isEmailTaken,
  loadSessionUserId,
  saveSessionUserId,
  updateUser,
} from '../data/users-repository';
import type { PaymentMethod, ProfileInput, SignUpInput, User } from '../features/account/types';
import { validateProfile, validateSignIn, validateSignUp } from '../features/account/validation';
import { storageFailure } from '../lib/errors';
import { newId } from '../lib/format';
import { deleteProfilePhoto } from '../services/profile-photo';
import { useDatabase } from './database-context';

type AuthContextType = {
  user: User | null;
  /** Each action resolves to an error message for the screen to show, or to null on success. */
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (input: SignUpInput) => Promise<string | null>;
  signOut: () => Promise<void>;
  updateProfile: (input: ProfileInput) => Promise<string | null>;
  setPaymentMethod: (method: PaymentMethod) => Promise<string | null>;
  /** `fileName` is a photo saved by pickProfilePhoto(), or null to go back to the initial. */
  setPhoto: (fileName: string | null) => Promise<string | null>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const SIGNED_OUT = 'Sign in to change your profile.';

export function AuthProvider({ children }: { children: ReactNode }) {
  const db = useDatabase();
  const [user, setUser] = useState<User | null>(null);
  const [restoring, setRestoring] = useState(true);

  // On launch, sign back in the rider who was signed in when the app was last closed.
  useEffect(() => {
    let active = true;
    loadSessionUserId(db)
      .then((id) => (id ? findUserById(db, id) : null))
      .then((saved) => {
        if (active) setUser(saved);
      })
      .catch((error) => {
        // Not being able to read the session is not fatal: the rider signs in again.
        storageFailure(error);
      })
      .finally(() => {
        if (active) setRestoring(false);
      });
    return () => {
      active = false;
    };
  }, [db]);

  const signIn = async (email: string, password: string) => {
    const invalid = validateSignIn(email, password);
    if (invalid) return invalid;
    try {
      const account = await findAccountByEmail(db, email);
      if (!account || !(await passwordMatches(password, account))) return 'Email or password is incorrect.';
      await saveSessionUserId(db, account.user.id);
      setUser(account.user);
      return null;
    } catch (error) {
      return storageFailure(error);
    }
  };

  const signUp = async (input: SignUpInput) => {
    const invalid = validateSignUp(input);
    if (invalid) return invalid;
    try {
      if (await isEmailTaken(db, input.email)) return 'An account with this email already exists.';
      const created: User = {
        id: newId(),
        fullName: input.fullName.trim(),
        email: input.email.trim(),
        phone: input.phone.trim(),
        paymentMethod: 'Cash',
        photo: null,
      };
      await insertAccount(db, { user: created, ...(await createCredentials(input.password)) });
      await saveSessionUserId(db, created.id);
      setUser(created);
      return null;
    } catch (error) {
      return storageFailure(error);
    }
  };

  const signOut = async () => {
    setUser(null);
    try {
      await saveSessionUserId(db, null);
    } catch (error) {
      storageFailure(error);
    }
  };

  /** Writes the changed rider to the database first, and only then shows the change on screen. */
  const saveUser = async (next: User) => {
    try {
      await updateUser(db, next);
      setUser(next);
      return null;
    } catch (error) {
      return storageFailure(error);
    }
  };

  const updateProfile = async (input: ProfileInput) => {
    if (!user) return SIGNED_OUT;
    const invalid = validateProfile(input);
    if (invalid) return invalid;
    try {
      if (await isEmailTaken(db, input.email, user.id)) return 'Another account already uses this email.';
    } catch (error) {
      return storageFailure(error);
    }
    return saveUser({ ...user, fullName: input.fullName.trim(), email: input.email.trim(), phone: input.phone.trim() });
  };

  const setPaymentMethod = async (paymentMethod: PaymentMethod) => {
    if (!user) return SIGNED_OUT;
    return saveUser({ ...user, paymentMethod });
  };

  const setPhoto = async (fileName: string | null) => {
    if (!user) return SIGNED_OUT;
    const previous = user.photo;
    const error = await saveUser({ ...user, photo: fileName });
    if (!error && previous && previous !== fileName) deleteProfilePhoto(previous);
    return error;
  };

  if (restoring) return <LoadingScreen />;

  return (
    <AuthContext.Provider value={{ user, signIn, signUp, signOut, updateProfile, setPaymentMethod, setPhoto }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}
