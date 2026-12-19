import { useCallback, useEffect, useRef, useState } from "react";
import { getAccountState, type AccountState } from "./chain";

export interface AsyncState<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  reload: () => void;
}

/**
 * Runs an async loader when its key changes; `reload` runs it again. Data is kept
 * during a reload, but never shown for a different key than it was loaded for.
 */
export function useAsync<T>(loader: () => Promise<T>, key: unknown[]): AsyncState<T> {
  const [result, setResult] = useState<{ key: string; data: T }>();
  const [error, setError] = useState<unknown>();
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const keyStr = JSON.stringify(key, (_k, v) => (typeof v === "bigint" ? v.toString() : v));

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(undefined);
    loaderRef
      .current()
      .then((data) => live && setResult({ key: keyStr, data }))
      .catch((e) => live && setError(e))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [keyStr, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const fresh = result?.key === keyStr;
  return { data: fresh ? result.data : undefined, error, loading: loading || (!fresh && !error), reload };
}

/** Network account, XLM and test-dollar balance of an address. */
export function useAccount(address: string | null): AsyncState<AccountState | null> {
  return useAsync(() => (address ? getAccountState(address) : Promise.resolve(null)), [address]);
}

export function useLocalStorage(key: string, initial: string): [string, (v: string) => void] {
  const [value, setValue] = useState(() => localStorage.getItem(key) ?? initial);
  const set = useCallback(
    (v: string) => {
      localStorage.setItem(key, v);
      setValue(v);
    },
    [key],
  );
  return [value, set];
}
