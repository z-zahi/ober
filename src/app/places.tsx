import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { FormError } from '../components/FormError';
import { PageTitle, SectionTitle } from '../components/PageTitle';
import { TextField } from '../components/TextField';
import { usePlaces } from '../context/places-context';
import { placeErrors } from '../features/account/validation';
import { hasErrors } from '../lib/form-errors';

export default function SavedPlacesScreen() {
  const { places, loadError, reload, addPlace, removePlace } = usePlaces();
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Field messages appear after the first Save Place tap and clear as each field is corrected.
  const errors = submitted ? placeErrors(label, address, places) : {};

  async function save() {
    setSubmitted(true);
    setError(null);
    if (hasErrors(placeErrors(label, address, places))) return;

    setSaving(true);
    const message = await addPlace(label, address);
    setSaving(false);
    setError(message);
    if (!message) {
      setLabel('');
      setAddress('');
      setSubmitted(false);
    }
  }

  async function remove(id: string) {
    setError(await removePlace(id));
  }

  return (
    <KeyboardAvoidingView className="flex-1 bg-white" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerClassName="p-6 pb-12" keyboardShouldPersistTaps="handled">
        <PageTitle title="Saved Places" subtitle="Fill pickup and destination in one tap from Home." />

        {loadError ? (
          <ErrorState title="Places not loaded" message={loadError} onRetry={reload} />
        ) : places.length === 0 ? (
          <View className="mb-6">
            <EmptyState title="No saved places" message="Add your home, work or university below." />
          </View>
        ) : (
          places.map((place) => (
            <View
              key={place.id}
              className="mb-3 flex-row items-center justify-between rounded-card border border-line-soft p-4">
              <View className="mr-3 flex-1">
                <Text className="text-lg font-bold text-ink">{place.label}</Text>
                <Text className="mt-1 text-muted">{place.address}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${place.label}`}
                onPress={() => remove(place.id)}
                className="rounded-field px-2 py-1 active:bg-surface">
                <Text className="font-semibold text-danger">Remove</Text>
              </Pressable>
            </View>
          ))
        )}

        <View className="mt-6">
          <SectionTitle>Add a place</SectionTitle>
          <TextField
            label="Name"
            placeholder="Home, Work, Gym…"
            value={label}
            onChangeText={setLabel}
            error={errors.label}
          />
          <TextField
            label="Address"
            placeholder="Street, area or landmark"
            value={address}
            onChangeText={setAddress}
            error={errors.address}
          />
          <FormError message={error} />
          <Button title={saving ? 'Saving…' : 'Save Place'} disabled={saving} onPress={save} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
