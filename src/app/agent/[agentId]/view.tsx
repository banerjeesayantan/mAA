import { useLocalSearchParams } from 'expo-router';
import { PlaceholderNotice } from '@/components/PlaceholderNotice';
import { parseAgentId } from '@/lib/ids';

export default function AgentViewScreen() {
  const { agentId } = useLocalSearchParams<{ agentId: string }>();
  // Malformed and nonexistent agents look identical, so nothing about other users' agents leaks.
  if (!parseAgentId(agentId)) {
    return <PlaceholderNotice title="Agent not found" phase={4} />;
  }
  return <PlaceholderNotice title="Agent overview" phase={4} />;
}
