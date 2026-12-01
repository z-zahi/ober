import '../../global.css';

import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ErrorState } from '../components/ErrorState';
import { AuthProvider } from '../context/auth-context';
import { DatabaseProvider } from '../context/database-context';
import { PlacesProvider } from '../context/places-context';
import { RidesProvider } from '../context/rides-context';

/** Catches an unexpected crash while drawing a screen, so the rider sees a way back instead of a blank app. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  console.warn('[ober] a screen crashed', error);
  return (
    <ErrorState
      fullScreen
      title="Something went wrong"
      message="Ober ran into a problem on this screen. Your trips and places are still saved on this phone."
      onRetry={retry}
    />
  );
}

export default function RootLayout() {
  return (
    <DatabaseProvider>
      <AuthProvider>
        <RidesProvider>
          <PlacesProvider>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: '#fff' },
                headerTitleStyle: { fontWeight: 'bold' },
                headerTintColor: '#000',
                headerBackButtonDisplayMode: 'minimal',
                contentStyle: { backgroundColor: '#fff' },
              }}>
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="demo" options={{ headerShown: false }} />
              <Stack.Screen name="(auth)" options={{ headerShown: false }} />
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="ride/confirm" options={{ title: 'Choose Ride' }} />
              <Stack.Screen
                name="ride/booked/[id]"
                options={{ title: 'Ride Scheduled', headerBackVisible: false, gestureEnabled: false }}
              />
              <Stack.Screen name="trip/[id]" options={{ title: 'Trip Details' }} />
              <Stack.Screen name="edit-profile" options={{ title: 'Edit Profile' }} />
              <Stack.Screen name="places" options={{ title: 'Saved Places' }} />
              <Stack.Screen name="payment" options={{ title: 'Payment Method' }} />
            </Stack>
          </PlacesProvider>
        </RidesProvider>
      </AuthProvider>
    </DatabaseProvider>
  );
}
