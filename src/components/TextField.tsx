import { useState, type ComponentRef, type Ref } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { color, radius, space, touchTarget, type as typography } from '@/theme';

interface Props extends Pick<
  TextInputProps,
  | 'value'
  | 'onChangeText'
  | 'autoComplete'
  | 'textContentType'
  | 'keyboardType'
  | 'returnKeyType'
  | 'onSubmitEditing'
  | 'editable'
  | 'maxLength'
  | 'autoCapitalize'
> {
  label: string;
  error?: string;
  /** Password fields: hidden by default with a Show/Hide control. */
  secret?: boolean;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
}

export function TextField({ label, error, secret, inputRef, editable = true, ...input }: Props) {
  const [revealed, setRevealed] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, !!error && styles.boxError, !editable && styles.disabled]}>
        <TextInput
          {...input}
          ref={inputRef}
          editable={editable}
          accessibilityLabel={label}
          secureTextEntry={!!secret && !revealed}
          autoCorrect={false}
          spellCheck={false}
          autoCapitalize={input.autoCapitalize ?? 'none'}
          style={styles.input}
          placeholderTextColor={color.textMuted}
        />
        {secret ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? `Hide ${label}` : `Show ${label}`}
            onPress={() => setRevealed((r) => !r)}
            style={styles.toggle}
          >
            <Text style={styles.toggleText}>{revealed ? 'Hide' : 'Show'}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  label: { ...typography.label, color: color.text },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
    paddingLeft: space.lg,
  },
  boxError: { borderColor: color.error },
  disabled: { opacity: 0.6 },
  input: { flex: 1, minHeight: touchTarget, color: color.text, ...typography.body },
  toggle: {
    minHeight: touchTarget,
    minWidth: touchTarget,
    paddingHorizontal: space.md,
    justifyContent: 'center',
  },
  toggleText: { ...typography.label, color: color.primary },
  error: { ...typography.caption, color: color.error },
});
