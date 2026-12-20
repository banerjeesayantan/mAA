import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Composer } from '@/components/Composer';
import { ConfigGate } from '@/components/ConfigGate';
import { PlaceholderNotice } from '@/components/PlaceholderNotice';
import { parseConfig } from '@/config/env';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

describe('ConfigGate', () => {
  it('shows the error screen, naming variables but never values, when config is invalid', async () => {
    const result = parseConfig({
      EXPO_PUBLIC_SUPABASE_URL: 'http://leaky.example',
      EXPO_PUBLIC_APP_ENV: 'production',
    });
    await render(
      <ConfigGate result={result}>
        <Text>APP CONTENT</Text>
      </ConfigGate>,
    );
    expect(screen.getByText('The app is not configured correctly')).toBeTruthy();
    expect(screen.getByText('EXPO_PUBLIC_SUPABASE_ANON_KEY')).toBeTruthy();
    expect(screen.queryByText('APP CONTENT')).toBeNull();
    expect(screen.queryByText(/leaky\.example/)).toBeNull();
  });

  it('renders the app when config is valid', async () => {
    const result = parseConfig({
      EXPO_PUBLIC_SUPABASE_URL: 'https://abcd.supabase.co',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_x',
      EXPO_PUBLIC_APP_ENV: 'development',
    });
    await render(
      <ConfigGate result={result}>
        <Text>APP CONTENT</Text>
      </ConfigGate>,
    );
    expect(screen.getByText('APP CONTENT')).toBeTruthy();
  });
});

describe('Composer', () => {
  it('is a disabled, labelled message input with no microphone or camera control', async () => {
    await render(<Composer />);
    const input = screen.getByLabelText(/Message input, disabled/);
    expect(input.props.editable).toBe(false);
    expect(screen.queryByLabelText(/microphone|camera/i)).toBeNull();
    expect(screen.getByText('AI companion based on family-provided memories.')).toBeTruthy();
  });
});

describe('PlaceholderNotice', () => {
  it('states the planned phase', async () => {
    await render(<PlaceholderNotice title="Help" phase={12} />);
    expect(screen.getByText('Not implemented yet. Planned for phase 12.')).toBeTruthy();
  });
});
