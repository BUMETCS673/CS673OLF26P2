import { pathId as id, type Id, type Request } from './request';
import type { ApiToken, ApiTokenCreated, ConnectedApp } from './types';

// Personal access tokens for MCP clients, and the apps connected over OAuth instead
export function createTokensApi(request: Request) {
  return {
    listTokens: () => request<ApiToken[]>('/api/tokens'),
    // null makes a token that never expires
    createToken: (name: string, expiresInDays: number | null = 90) =>
      request<ApiTokenCreated>('/api/tokens', { method: 'POST', body: { name, expires_in_days: expiresInDays } }),
    revokeToken: (tokenId: Id) => request<null>(`/api/tokens/${id(tokenId)}`, { method: 'DELETE' }),
    listApps: () => request<ConnectedApp[]>('/api/oauth/apps'),
    disconnectApp: (clientId: string) => request<null>(`/api/oauth/apps/${id(clientId)}`, { method: 'DELETE' }),
  };
}

export type TokensApi = ReturnType<typeof createTokensApi>;
