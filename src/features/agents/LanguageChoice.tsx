import { View } from 'react-native';
import { ChoiceRow } from '@/components/ChoiceRow';
import { space } from '@/theme';
import { LANGUAGES } from './languages';

export function LanguageChoice({
  value,
  onChange,
}: {
  value: string;
  onChange: (code: string) => void;
}) {
  return (
    <View style={{ gap: space.sm }} accessibilityRole="radiogroup" accessibilityLabel="Language">
      {LANGUAGES.map((l) => (
        <ChoiceRow
          key={l.code}
          label={l.label}
          selected={value === l.code}
          onPress={() => onChange(l.code)}
        />
      ))}
    </View>
  );
}
