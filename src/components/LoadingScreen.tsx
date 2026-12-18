import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { color } from '@/theme';

export function LoadingScreen() {
  return (
    <View style={styles.wrap} accessible accessibilityLabel="Loading">
      <ActivityIndicator size="large" color={color.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.background,
  },
});
