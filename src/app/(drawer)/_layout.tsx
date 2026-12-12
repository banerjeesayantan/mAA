import { Drawer } from 'expo-router/drawer';
import { DrawerContent } from '@/components/DrawerContent';
import { color } from '@/theme';

export default function DrawerLayout() {
  return (
    <Drawer
      drawerContent={() => <DrawerContent />}
      screenOptions={{
        headerStyle: { backgroundColor: color.background },
        headerTintColor: color.text,
        drawerStyle: { backgroundColor: color.background },
        sceneStyle: { backgroundColor: color.background },
      }}
    >
      <Drawer.Screen name="index" options={{ title: 'Companion' }} />
      <Drawer.Screen name="account" options={{ title: 'Account' }} />
      <Drawer.Screen name="help" options={{ title: 'Help' }} />
    </Drawer>
  );
}
