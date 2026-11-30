import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/** Load data when the screen is focused, then refresh every `everyMs` while it stays focused. */
export function usePoll<T>(load: () => Promise<T>, everyMs = 4000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fn = useRef(load);
  fn.current = load;

  const refresh = useCallback(async () => {
    try {
      setData(await fn.current());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
      const t = setInterval(refresh, everyMs);
      return () => clearInterval(t);
    }, [refresh, everyMs]),
  );

  return { data, error, refresh };
}
