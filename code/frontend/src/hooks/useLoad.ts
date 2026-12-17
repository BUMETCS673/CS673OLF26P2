import { useCallback, useEffect, useState } from 'react';

interface Result<T> {
  load: (() => Promise<T>) | null;
  revision: number;
  data: T | undefined;
  error: unknown;
}

/**
 * Runs `load` on mount and on each reload(), and keeps the answer. Wrap `load` in useCallback,
 * since a new function means a new load.
 *
 * The result is tagged with the load and revision it answers, so `loading` is derived rather than
 * set at the top of the effect, which would cost an extra render. A late answer to an older load is
 * ignored. `revision` counts reloads, for keying a child that should start over, and setData edits
 * the loaded data in place.
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Result<T>>({ load: null, revision: -1, data: undefined, error: null });
  const loading = result.load !== load || result.revision !== revision;

  useEffect(() => {
    let active = true;
    load().then(
      (data) => {
        if (active) setResult({ load, revision, data, error: null });
      },
      (error: unknown) => {
        if (active) setResult({ load, revision, data: undefined, error });
      },
    );
    return () => {
      active = false;
    };
  }, [load, revision]);

  const reload = useCallback(() => setRevision((count) => count + 1), []);
  // A no-op until data has loaded
  const setData = useCallback(
    (update: (data: T) => T) =>
      setResult((current) => (current.data === undefined ? current : { ...current, data: update(current.data) })),
    [],
  );

  return { data: result.data, error: result.error, loading, revision, reload, setData };
}
