import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ConfigGate } from '@/components/ConfigGate';
import { configResult } from '@/config';
import { color } from '@/theme';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="dark" />
      <ConfigGate result={configResult}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: color.background },
            headerTintColor: color.text,
            contentStyle: { backgroundColor: color.background },
          }}
        >
          <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
          <Stack.Screen name="agent/new" options={{ title: 'New agent' }} />
          <Stack.Screen name="agent/[agentId]/view" options={{ title: 'Agent' }} />
          <Stack.Screen name="agent/[agentId]/edit" options={{ title: 'Edit agent' }} />
          <Stack.Screen name="(auth)/welcome" options={{ title: 'Welcome' }} />
        </Stack>
      </ConfigGate>
    </GestureHandlerRootView>
  );
}
