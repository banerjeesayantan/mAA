import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Composer } from '@/components/Composer';
import { ConfigGate } from '@/components/ConfigGate';
import { PlaceholderNotice } from '@/components/PlaceholderNotice';
import { parseConfig } from '@/config/env';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useLocalSearchParams: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

// eslint-disable-next-line import/first
import { useLocalSearchParams } from 'expo-router';
// eslint-disable-next-line import/first
import AgentViewScreen from '@/app/agent/[agentId]/view';
// eslint-disable-next-line import/first
import CompanionScreen from '@/app/(drawer)/index';
// eslint-disable-next-line import/first
import { DrawerContent } from '@/components/DrawerContent';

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

describe('companion screen skeleton', () => {
  it('is honest about missing features and discloses AI', async () => {
    await render(<CompanionScreen />);
    expect(screen.getByText('No companion yet')).toBeTruthy();
    expect(screen.getByText(/Not implemented yet/)).toBeTruthy();
    expect(screen.getByText('AI companion based on family-provided memories.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add agent' })).toBeTruthy();
  });

  it('has no microphone or camera control', async () => {
    await render(<CompanionScreen />);
    expect(screen.queryByLabelText(/microphone|camera/i)).toBeNull();
  });

  it('has a disabled, labelled message input', async () => {
    await render(<Composer />);
    const input = screen.getByLabelText(/Message input, disabled/);
    expect(input.props.editable).toBe(false);
  });
});

describe('drawer content', () => {
  it('shows an empty agent list and primary routes', async () => {
    await render(<DrawerContent />);
    expect(screen.getByText(/No agents yet/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New agent' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Account' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Help' })).toBeTruthy();
  });
});

describe('agent route param handling', () => {
  const mocked = useLocalSearchParams as jest.Mock;
  it('shows the same "not found" for malformed ids', async () => {
    mocked.mockReturnValue({ agentId: "1' or '1'='1" });
    await render(<AgentViewScreen />);
    expect(screen.getByText('Agent not found')).toBeTruthy();
  });
  it('accepts a well-formed id without inventing agent data', async () => {
    mocked.mockReturnValue({ agentId: '3f2b8c1e-5d4a-4b6c-9e7f-0a1b2c3d4e5f' });
    await render(<AgentViewScreen />);
    expect(screen.getByText('Agent overview')).toBeTruthy();
    expect(screen.getByText(/Not implemented yet/)).toBeTruthy();
  });
});

describe('PlaceholderNotice', () => {
  it('states the planned phase', async () => {
    await render(<PlaceholderNotice title="Help" phase={12} />);
    expect(screen.getByText('Not implemented yet. Planned for phase 12.')).toBeTruthy();
  });
});
