import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { color, space, type as typography } from '@/theme';

export default function WelcomeScreen() {
  const router = useRouter();
  return (
    <View style={styles.screen}>
      <View style={styles.copy}>
        <Text style={styles.title} accessibilityRole="header">
          Family Memory Companion
        </Text>
        <Text style={styles.body}>
          A private place to keep the stories and memories of the people you love, and to talk with
          an AI companion built only from material your family provides.
        </Text>
        <Text style={styles.note}>
          The companion is an AI. It is never the real person, and it only knows what you choose to
          give it. Each companion keeps its own private memory.
        </Text>
      </View>
      <View style={styles.actions}>
        <Button label="Create an account" onPress={() => router.push('/sign-up')} />
        <Button label="Sign in" variant="secondary" onPress={() => router.push('/sign-in')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: space.xl,
    justifyContent: 'space-between',
    backgroundColor: color.background,
  },
  copy: { flex: 1, justifyContent: 'center', gap: space.lg },
  title: { ...typography.display, color: color.text },
  body: { ...typography.body, color: color.text },
  note: { ...typography.caption, color: color.textMuted },
  actions: { gap: space.md },
});
