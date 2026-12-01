import { Text, View } from 'react-native';

import { Button } from './Button';

type ErrorStateProps = { title: string; message: string; onRetry?: () => void; fullScreen?: boolean };

/** Something failed that the rider can only wait out or retry: says what happened and offers Try Again. */
export function ErrorState({ title, message, onRetry, fullScreen }: ErrorStateProps) {
  return (
    <View
      accessibilityRole="alert"
      className={fullScreen ? 'flex-1 justify-center bg-white p-6' : 'mb-6 rounded-card bg-surface p-6'}>
      <Text className="text-center text-lg font-bold text-ink">{title}</Text>
      <Text className="mt-2 text-center text-muted">{message}</Text>
      {onRetry ? <Button title="Try Again" variant="outline" className="mt-5" onPress={onRetry} /> : null}
    </View>
  );
}
