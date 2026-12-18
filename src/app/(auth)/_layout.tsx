import { Stack } from 'expo-router';
import { color } from '@/theme';

// Without an anchor the router picks an arbitrary first screen for signed-out users.
export const unstable_settings = { anchor: 'welcome' };

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: color.background },
        headerTintColor: color.text,
        headerShadowVisible: false,
        title: '',
        contentStyle: { backgroundColor: color.background },
      }}
    >
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
    </Stack>
  );
}
