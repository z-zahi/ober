import { useState } from 'react';
import { Image, Text, View } from 'react-native';

type AvatarProps = { name: string; photoUri?: string | null };

/** The rider's profile photo, or the first letter of their name when there is no photo. */
export function Avatar({ name, photoUri }: AvatarProps) {
  // A photo file that has gone missing falls back to the initial instead of an empty circle.
  const [failedUri, setFailedUri] = useState<string | null>(null);

  if (photoUri && failedUri !== photoUri) {
    return (
      <Image
        accessibilityLabel="Profile photo"
        source={{ uri: photoUri }}
        onError={() => setFailedUri(photoUri)}
        className="h-[90px] w-[90px] rounded-full bg-surface"
      />
    );
  }

  return (
    <View className="h-[90px] w-[90px] items-center justify-center rounded-full bg-ink">
      <Text className="text-4xl font-bold text-white">{name.trim().charAt(0).toUpperCase() || '?'}</Text>
    </View>
  );
}
