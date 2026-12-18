import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { LoadingScreen } from '@/components/LoadingScreen';
import { useAuth } from '@/features/auth/AuthProvider';
import { parseAuthCallback } from '@/features/auth/callbackParams';
import { failureMessage } from '@/features/auth/errors';
import { color, space, type as typography } from '@/theme';

/**
 * Landing route for `familymemory://auth/callback` (email confirmation and password recovery).
 * Parameters are validated before use; the code is exchanged exactly once; nothing from the
 * link is logged or displayed.
 */
export default function AuthCallbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { exchangeCode, status, passwordRecovery } = useAuth();
  const started = useRef(false);
  const [exchanged, setExchanged] = useState(false);
  const [exchangeProblem, setExchangeProblem] = useState<string | null>(null);
  const parsed = useMemo(() => parseAuthCallback(params), [params]);

  useEffect(() => {
    if (started.current || parsed.kind !== 'code') return;
    started.current = true; // a code is single-use: never exchange twice
    void exchangeCode(parsed.code).then((result) => {
      if (result.ok) setExchanged(true);
      else setExchangeProblem(failureMessage(result.failure, 'link'));
    });
  }, [parsed, exchangeCode]);

  const problem =
    parsed.kind !== 'code' ? failureMessage({ kind: 'invalid_link' }, 'link') : exchangeProblem;

  useEffect(() => {
    if (exchanged && status === 'signedIn') {
      router.replace(passwordRecovery ? '/reset-password' : '/');
    }
  }, [exchanged, status, passwordRecovery, router]);

  if (!problem) return <LoadingScreen />;
  return (
    <View style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">
        We could not use that link
      </Text>
      <Text style={styles.body}>{problem}</Text>
      <Button label="Go to sign in" onPress={() => router.replace('/')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: space.xl,
    gap: space.lg,
    justifyContent: 'center',
    backgroundColor: color.background,
  },
  title: { ...typography.heading, color: color.text },
  body: { ...typography.body, color: color.text },
});
