import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { FormError } from '../components/FormError';
import { TextField } from '../components/TextField';
import { useAuth } from '../context/auth-context';
import { profileErrors } from '../features/account/validation';
import { messageFor } from '../lib/errors';
import { hasErrors } from '../lib/form-errors';
import { deleteProfilePhoto, pickProfilePhoto, profilePhotoUri, type PhotoSource } from '../services/profile-photo';

export default function EditProfileScreen() {
  const { user, updateProfile, setPhoto } = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changingPhoto, setChangingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const input = { fullName, email, phone };
  // Field messages appear after the first Save tap and clear as each field is corrected.
  const errors = submitted ? profileErrors(input) : {};

  async function save() {
    setSubmitted(true);
    setError(null);
    if (hasErrors(profileErrors(input))) return;

    setSaving(true);
    const message = await updateProfile(input);
    setSaving(false);
    setError(message);
    if (!message) router.back();
  }

  /** Device camera or photo library → a file in the app's documents folder → the rider's profile. */
  async function changePhoto(source: PhotoSource) {
    setChangingPhoto(true);
    setPhotoError(null);
    try {
      const fileName = await pickProfilePhoto(source);
      if (fileName) {
        const message = await setPhoto(fileName);
        if (message) {
          deleteProfilePhoto(fileName);
          setPhotoError(message);
        }
      }
    } catch (caught) {
      setPhotoError(messageFor(caught, 'We could not change your photo. Please try again.'));
    } finally {
      setChangingPhoto(false);
    }
  }

  async function removePhoto() {
    setPhotoError(await setPhoto(null));
  }

  return (
    <KeyboardAvoidingView className="flex-1 bg-white" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerClassName="p-6 pb-12" keyboardShouldPersistTaps="handled">
        <View className="mb-6 items-center">
          <Avatar name={fullName} photoUri={user?.photo ? profilePhotoUri(user.photo) : null} />

          <View className="mt-4 flex-row flex-wrap justify-center gap-2">
            <PhotoAction title="Take Photo" disabled={changingPhoto} onPress={() => changePhoto('camera')} />
            <PhotoAction title="Choose Photo" disabled={changingPhoto} onPress={() => changePhoto('library')} />
            {user?.photo ? <PhotoAction title="Remove Photo" disabled={changingPhoto} onPress={removePhoto} /> : null}
          </View>

          {photoError ? (
            <Text accessibilityRole="alert" className="mt-3 text-center text-[13px] text-danger">
              {photoError}
            </Text>
          ) : null}
        </View>

        <TextField
          label="Full Name"
          value={fullName}
          onChangeText={setFullName}
          error={errors.fullName}
          autoComplete="name"
        />
        <TextField
          label="Email Address"
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
        />
        <TextField
          label="Phone Number"
          value={phone}
          onChangeText={setPhone}
          error={errors.phone}
          keyboardType="phone-pad"
        />

        <FormError message={error} />
        <Button title={saving ? 'Saving…' : 'Save Changes'} disabled={saving} onPress={save} />
        <Button title="Cancel" variant="outline" className="mt-3" onPress={() => router.back()} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function PhotoAction({ title, disabled, onPress }: { title: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className={`rounded-full border border-line px-4 py-2 active:bg-surface ${disabled ? 'opacity-50' : ''}`}>
      <Text className="font-semibold text-ink">{title}</Text>
    </Pressable>
  );
}
