import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { LoadingScreen } from '../components/LoadingScreen';
import {
  changeEmail,
  restoreSession,
  saveProfile,
  signInAccount,
  signOutAccount,
  signUpAccount,
} from '../data/users-repository';
import type { PaymentMethod, ProfileInput, SignUpInput, User } from '../features/account/types';
import { validateProfile, validateSignIn, validateSignUp } from '../features/account/validation';
import { storageFailure } from '../lib/errors';
import { deleteProfilePhoto } from '../services/profile-photo';
import { useDatabase } from './database-context';

type AuthContextType = {
  user: User | null;
  /** A new email waiting for the rider to open the confirmation link Supabase sent to it. */
  pendingEmail: string | null;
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
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);

  // On launch, sign back in the rider whose Supabase session was saved on the phone.
  useEffect(() => {
    let active = true;
    restoreSession(db)
      .then((saved) => {
        if (active) setUser(saved);
      })
      .catch((error) => {
        // Not being able to restore the session (for example offline) is not fatal: the rider signs in again.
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
      const signedIn = await signInAccount(db, email, password);
      if (!signedIn) return 'Email or password is incorrect.';
      setUser(signedIn);
      return null;
    } catch (error) {
      return storageFailure(error);
    }
  };

  const signUp = async (input: SignUpInput) => {
    const invalid = validateSignUp(input);
    if (invalid) return invalid;
    try {
      const created = await signUpAccount(db, input);
      if (created === 'taken') return 'An account with this email already exists.';
      setUser(created);
      return null;
    } catch (error) {
      return storageFailure(error);
    }
  };

  const signOut = async () => {
    setUser(null);
    setPendingEmail(null);
    try {
      await signOutAccount(db);
    } catch (error) {
      storageFailure(error);
    }
  };

  /** Writes the changed rider to Supabase first, and only then shows the change on screen. */
  const saveUser = async (next: User) => {
    try {
      await saveProfile(db, next);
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
    // Supabase keeps emails in lower case, so ALI@ober.app is the same address as ali@ober.app.
    const email = input.email.trim().toLowerCase();
    let shownEmail = user.email;
    if (email !== user.email) {
      try {
        const answer = await changeEmail(db, email);
        if (answer === 'taken') return 'Another account already uses this email.';
        // Until the link is opened the rider still signs in with the old address, so keep showing it.
        if (answer === 'changed') shownEmail = email;
        setPendingEmail(answer === 'confirm' ? email : null);
      } catch (error) {
        return storageFailure(error);
      }
    }
    return saveUser({ ...user, fullName: input.fullName.trim(), email: shownEmail, phone: input.phone.trim() });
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
    <AuthContext.Provider value={{ user, pendingEmail, signIn, signUp, signOut, updateProfile, setPaymentMethod, setPhoto }}>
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
