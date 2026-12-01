import { Text, TextInput, View, type TextInputProps } from 'react-native';

type TextFieldProps = TextInputProps & { label: string; error?: string };

/** A labelled input. With `error` set, the border turns red and the message shows under the field. */
export function TextField({ label, error, ...props }: TextFieldProps) {
  return (
    <View className="mb-5">
      <Text className="mb-2 text-[15px] font-semibold text-ink">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        className={`rounded-field border p-[15px] text-base text-ink ${error ? 'border-danger' : 'border-line'}`}
        placeholderTextColor="#999999"
        {...props}
      />
      {error ? (
        <Text accessibilityRole="alert" className="mt-1.5 text-[13px] text-danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
