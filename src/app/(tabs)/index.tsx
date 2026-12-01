import { Link, useRouter } from 'expo-router';
import { LocateFixed } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '../../components/Button';
import { TextField } from '../../components/TextField';
import { usePlaces } from '../../context/places-context';
import { tripErrors } from '../../features/bookings/trip';
import { messageFor } from '../../lib/errors';
import { hasErrors } from '../../lib/form-errors';
import { reverseGeocode } from '../../services/google-maps';
import { getCurrentCoordinates } from '../../services/location';

type Field = 'pickup' | 'destination';

export default function HomeScreen() {
  const [pickup, setPickup] = useState('');
  const [destination, setDestination] = useState('');
  const [activeField, setActiveField] = useState<Field>('destination');
  const [submitted, setSubmitted] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const { places } = usePlaces();
  const router = useRouter();

  // Field messages appear after the first Choose a Ride tap and clear as each field is corrected.
  const errors = submitted ? tripErrors(pickup, destination) : {};

  function chooseRide() {
    setSubmitted(true);
    if (hasErrors(tripErrors(pickup, destination))) return;

    router.push({
      pathname: '/ride/confirm',
      params: { pickup: pickup.trim(), destination: destination.trim() },
    });
  }

  function fillFromPlace(address: string) {
    if (activeField === 'pickup') setPickup(address);
    else setDestination(address);
  }

  /** Device location (expo-location) → Google Geocoding API → the pickup field. */
  async function fillPickupFromLocation() {
    setLocating(true);
    setLocationError(null);
    try {
      const coordinates = await getCurrentCoordinates();
      setPickup(await reverseGeocode(coordinates));
    } catch (error) {
      setLocationError(messageFor(error, 'We could not find your location. Please type your pickup address.'));
    } finally {
      setLocating(false);
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-white"
      contentContainerClassName="flex-grow justify-center p-6"
      keyboardShouldPersistTaps="handled">
      <Text className="text-4xl font-bold text-ink">Ober App</Text>
      <Text className="mt-5 text-[28px] font-bold text-ink">Where to?</Text>
      <Text className="mb-[30px] mt-2 text-muted">Plan your next ride.</Text>

      <TextField
        label="Pickup location"
        placeholder="Enter pickup location"
        value={pickup}
        onChangeText={setPickup}
        onFocus={() => setActiveField('pickup')}
        error={errors.pickup}
      />

      <View className="-mt-2 mb-5">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: locating }}
          disabled={locating}
          onPress={fillPickupFromLocation}
          className="flex-row items-center gap-2 self-start rounded-full bg-surface px-4 py-2 active:opacity-70">
          {locating ? <ActivityIndicator color="#000" size="small" /> : <LocateFixed color="#000" size={16} />}
          <Text className="font-semibold text-ink">{locating ? 'Finding your location…' : 'Use my current location'}</Text>
        </Pressable>
        {locationError ? (
          <Text accessibilityRole="alert" className="mt-2 text-[13px] text-danger">
            {locationError}
          </Text>
        ) : null}
      </View>

      <TextField
        label="Destination"
        placeholder="Where are you going?"
        value={destination}
        onChangeText={setDestination}
        onFocus={() => setActiveField('destination')}
        error={errors.destination}
      />

      <View className="mb-5">
        <Text className="mb-2 text-[13px] text-subtle">
          Saved places · tap one to fill the {activeField === 'pickup' ? 'pickup location' : 'destination'}
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {places.map((place) => (
            <Pressable
              key={place.id}
              accessibilityRole="button"
              onPress={() => fillFromPlace(place.address)}
              className="rounded-full border border-line px-4 py-2 active:bg-surface">
              <Text className="font-semibold text-ink">{place.label}</Text>
            </Pressable>
          ))}
          <Link href="/places" asChild>
            <Pressable accessibilityRole="button" className="rounded-full bg-surface px-4 py-2 active:opacity-70">
              <Text className="font-semibold text-muted">+ Add place</Text>
            </Pressable>
          </Link>
        </View>
      </View>

      <Button title="Choose a Ride" className="mt-2" onPress={chooseRide} />
      <Text className="mt-4 text-xs text-muted">Made by Daniella</Text>
    </ScrollView>
  );
}
