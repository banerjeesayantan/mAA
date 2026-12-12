import type { ReactNode } from 'react';
import type { ConfigResult } from '@/config';
import { ConfigErrorScreen } from './ConfigErrorScreen';

/** Renders the app only when configuration is valid; otherwise fails loudly. */
export function ConfigGate({ result, children }: { result: ConfigResult; children: ReactNode }) {
  if (!result.ok) return <ConfigErrorScreen issues={result.issues} />;
  return <>{children}</>;
}
