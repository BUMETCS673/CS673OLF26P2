import { useCallback, useRef, useState } from 'react';

import { toFailure, type Failure } from '../api/client';

/**
 * Runs one request at a time and keeps its failure. The ref blocks a second click that lands before
 * React re-renders with `busy`. A 401 isn't kept, since the API client signs out on it.
 */
export function useRequest() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure | null>(null);

  const run = useCallback(async (request: () => Promise<unknown>, onFailure?: () => void) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await request();
    } catch (err) {
      const failure = toFailure(err);
      if (failure.code !== 'unauthorized') {
        setError(failure);
        onFailure?.();
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

  return { busy, error, setError, run };
}
