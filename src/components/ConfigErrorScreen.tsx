import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ConfigIssue } from '@/config';
import { color, space, type as typography } from '@/theme';

/** Shown instead of the app when configuration is invalid. Never displays configuration values. */
export function ConfigErrorScreen({ issues }: { issues: ConfigIssue[] }) {
  return (
    <ScrollView contentContainerStyle={styles.container} accessibilityLabel="Configuration error">
      <Text style={styles.title} accessibilityRole="header">
        The app is not configured correctly
      </Text>
      <Text style={styles.body}>
        This build is missing or has invalid settings, so it cannot start safely. Fix the items
        below and rebuild. See .env.example.
      </Text>
      {issues.map((issue) => (
        <View key={`${issue.variable}:${issue.problem}`} style={styles.issue}>
          <Text style={styles.variable}>{issue.variable}</Text>
          <Text style={styles.body}>{issue.problem}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: space.xl,
    paddingTop: space.xxxl,
    gap: space.lg,
    backgroundColor: color.background,
  },
  title: { ...typography.heading, color: color.error },
  body: { ...typography.body, color: color.text },
  issue: { gap: space.xs },
  variable: { ...typography.label, color: color.text },
});
