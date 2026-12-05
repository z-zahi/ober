import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { LoadingScreen } from '../components/LoadingScreen';
import { useAuth } from '../context/auth-context';
import { useRides } from '../context/rides-context';
import type { PaymentMethod } from '../features/account/types';
import { demoAccount } from '../features/demo-data';

const TWO_DAYS = 2 * 24 * 60 * 60 * 1000;

/**
 * Presentation shortcut, development builds only: `ober://demo?to=/trips` signs in the demo account
 * and opens `to`. Add `book=1` to schedule a sample ride first; `{id}` in `to` becomes that ride's id,
 * for example `ober://demo?book=1&to=/ride/booked/{id}`.
 * With Expo Go the link is `exp://<host>:8081/--/demo?to=/trips`.
 * A release build ignores the link, because it signs in without typing the password.
 */
export default function DemoScreen() {
  if (!__DEV__) return <Redirect href="/" />;
  return <DemoShortcut />;
}

function DemoShortcut() {
  const { to, book } = useLocalSearchParams<{ to?: string; book?: string }>();
  const { user, signIn } = useAuth();
  const { addRide } = useRides();
  const signingIn = useRef(false);
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;

    // First pass: sign in. The effect runs again once `user` is set, with an addRide for that rider.
    if (!user) {
      if (signingIn.current) return;
      signingIn.current = true;
      signIn(demoAccount.email, demoAccount.password).then((error) => {
        if (error) router.replace('/');
      });
      return;
    }
    done.current = true;

    async function open(paymentMethod: PaymentMethod) {
      let target = to;
      if (book) {
        const scheduledAt = new Date(Date.now() + TWO_DAYS);
        scheduledAt.setHours(9, 30, 0, 0);
        const { ride } = await addRide({
          pickup: 'Madinaty Gate 1',
          destination: 'The British University in Egypt, El Sherouk',
          carType: 'OberX',
          paymentMethod,
          scheduledAt: scheduledAt.toISOString(),
        });
        if (ride && target) target = target.replace('{id}', ride.id);
      }

      router.replace('/(tabs)');
      if (target && target !== '/') router.push(target as Href);
    }

    open(user.paymentMethod);
  }, [user, to, book, signIn, addRide]);

  return <LoadingScreen />;
}
