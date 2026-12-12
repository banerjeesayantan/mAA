import { useLocalSearchParams } from 'expo-router';
import { PlaceholderNotice } from '@/components/PlaceholderNotice';
import { parseAgentId } from '@/lib/ids';

export default function AgentEditScreen() {
  const { agentId } = useLocalSearchParams<{ agentId: string }>();
  if (!parseAgentId(agentId)) {
    return <PlaceholderNotice title="Agent not found" phase={4} />;
  }
  return <PlaceholderNotice title="Edit agent" phase={4} />;
}
