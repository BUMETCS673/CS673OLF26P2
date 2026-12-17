import { pathId as id, type Request } from './request';
import type { Consent, ConsentResult } from './types';

// The consent step when an MCP client signs in over OAuth
export function createOAuthApi(request: Request) {
  const path = (requestId: string) => `/api/oauth/consent/${id(requestId)}`;
  return {
    getConsent: (requestId: string) => request<Consent>(path(requestId)),
    decide: (requestId: string, approve: boolean) =>
      request<ConsentResult>(path(requestId), { method: 'POST', body: { approve } }),
  };
}

export type OAuthApi = ReturnType<typeof createOAuthApi>;
