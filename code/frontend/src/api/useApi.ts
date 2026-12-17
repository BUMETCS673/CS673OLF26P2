import { useMemo } from 'react';

import { useAuth } from '../auth/AuthContext';
import { createAuthenticatedApi, type Request } from './request';

// One API client per page, signed out on a 401. Pass a module-level factory such as
// createDecksApi, so the memo stays stable across renders.
export function useApi<Api>(createApi: (request: Request) => Api): Api {
  const { expireSession } = useAuth();
  return useMemo(() => createAuthenticatedApi(createApi, expireSession), [createApi, expireSession]);
}
