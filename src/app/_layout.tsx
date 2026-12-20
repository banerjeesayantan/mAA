import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ConfigGate } from '@/components/ConfigGate';
import { LoadingScreen } from '@/components/LoadingScreen';
import { configResult } from '@/config';
import { AgentsProvider } from '@/features/agents/AgentsProvider';
import { createSupabaseAgentsApi } from '@/features/agents/supabaseAgentsApi';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { resolveRouteAccess } from '@/features/auth/routeAccess';
import { createSupabaseAuthService } from '@/features/auth/supabaseAuthService';
import { getSupabase } from '@/lib/supabase';
import { color } from '@/theme';

function RootNavigator() {
  const router = useRouter();
  const { status, passwordRecovery } = useAuth();
  const inRecovery = status === 'signedIn' && passwordRecovery;

  // A recovery session may only reach the reset screen, however the event arrived.
  useEffect(() => {
    if (inRecovery) router.replace('/reset-password');
  }, [inRecovery, router]);

  if (status === 'loading') return <LoadingScreen />;
  const access = resolveRouteAccess(status, passwordRecovery);
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: color.background },
        headerTintColor: color.text,
        contentStyle: { backgroundColor: color.background },
      }}
    >
      <Stack.Protected guard={access.auth}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={access.recovery}>
        <Stack.Screen
          name="reset-password"
          options={{ title: 'New password', headerBackVisible: false }}
        />
      </Stack.Protected>
      <Stack.Protected guard={access.app}>
        <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
        <Stack.Screen name="agent/new" options={{ title: 'New agent' }} />
        <Stack.Screen name="agent/[agentId]/view" options={{ title: 'Agent' }} />
        <Stack.Screen name="agent/[agentId]/edit" options={{ title: 'Edit agent' }} />
      </Stack.Protected>
      {/* Always reachable: email links can arrive in any auth state. */}
      <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
    </Stack>
  );
}

function AuthenticatedRoot() {
  const service = useMemo(() => createSupabaseAuthService(getSupabase().auth), []);
  const agentsApi = useMemo(() => createSupabaseAgentsApi(getSupabase()), []);
  return (
    <AuthProvider service={service}>
      <AgentsProvider api={agentsApi} storage={AsyncStorage}>
        <RootNavigator />
      </AgentsProvider>
    </AuthProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="dark" />
      <ConfigGate result={configResult}>
        <AuthenticatedRoot />
      </ConfigGate>
    </GestureHandlerRootView>
  );
}
