import type { AgentFailureKind } from './types';

export function agentFailureMessage(kind: AgentFailureKind): string {
  switch (kind) {
    case 'limit_reached':
      return 'Your plan does not allow more companions. Plans and upgrades arrive with billing.';
    case 'not_found':
      return 'That companion could not be found.';
    case 'invalid':
      return 'Please check the details and try again.';
    case 'unavailable':
      return 'This companion cannot be changed right now.';
    case 'unauthorized':
      return 'Your session expired. Please sign in again.';
    case 'network':
      return 'Could not reach the server. Check your connection and try again.';
    case 'unknown':
      return 'Something went wrong. Please try again.';
  }
}
