import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '@/services/api';

export interface QueryState<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  /** True while re-fetching with data already on screen. */
  refreshing: boolean;
  refetch: () => Promise<void>;
  setData: (updater: T | undefined | ((prev: T | undefined) => T | undefined)) => void;
}

/**
 * Minimal data-fetching hook: refetches whenever `deps` change, ignores
 * responses that arrive out of order, and keeps previous data while
 * refreshing (no flicker on filter changes).
 */
export function useQuery<T>(fetcher: () => Promise<T>, deps: unknown[], opts: { enabled?: boolean } = {}): QueryState<T> {
  const enabled = opts.enabled ?? true;
  const [data, setDataState] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [refreshing, setRefreshing] = useState(false);
  const reqId = useRef(0);
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });
  const hasData = useRef(false);

  const run = useCallback(async () => {
    const id = ++reqId.current;
    if (hasData.current) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await fetcherRef.current();
      if (id !== reqId.current) return;
      hasData.current = true;
      setDataState(result);
    } catch (e) {
      if (id !== reqId.current) return;
      setError(errorMessage(e));
    } finally {
      if (id === reqId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    // Data fetching is the one legitimate "sync with an external system" effect here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (enabled) void run();
    else setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, run, ...deps]);

  const setData = useCallback((updater: T | undefined | ((prev: T | undefined) => T | undefined)) => {
    setDataState((prev) => (typeof updater === 'function' ? (updater as (p: T | undefined) => T | undefined)(prev) : updater));
  }, []);

  return { data, error, loading, refreshing, refetch: run, setData };
}
