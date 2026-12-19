import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * List state (filters, sort, page) stored in the URL so views are shareable
 * and survive reloads / back navigation.
 */
export function useListParams(defaults: Record<string, string>) {
  const [sp, setSp] = useSearchParams();

  const get = useCallback((k: string) => sp.get(k) ?? defaults[k] ?? '', [sp, defaults]);

  const set = useCallback(
    (patch: Record<string, string | number | undefined>) => {
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined || v === '' || String(v) === defaults[k]) next.delete(k);
            else next.set(k, String(v));
          }
          // Any filter change returns to the first page.
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setSp, defaults],
  );

  return { get, set, params: sp };
}
