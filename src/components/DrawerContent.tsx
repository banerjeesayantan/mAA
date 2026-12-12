import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from './Button';
import { color, space, type as typography } from '@/theme';

/** Phase 1 drawer: no agents exist, so it shows an honest empty state and the primary routes. */
export function DrawerContent() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.wrap}>
      <Text style={styles.workspace} accessibilityRole="header">
        Family Memory Companion
      </Text>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Agents</Text>
        <Text style={styles.body}>No agents yet. Agent creation arrives in phase 4.</Text>
        <Button label="New agent" variant="secondary" onPress={() => router.push('/agent/new')} />
      </View>
      <View style={styles.section}>
        <Button label="Account" variant="secondary" onPress={() => router.push('/account')} />
        <Button label="Help" variant="secondary" onPress={() => router.push('/help')} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: space.lg, gap: space.xl, backgroundColor: color.background },
  workspace: { ...typography.heading, color: color.text },
  section: { gap: space.md },
  sectionTitle: { ...typography.label, color: color.textMuted },
  body: { ...typography.body, color: color.text },
});
