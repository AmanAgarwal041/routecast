import { useCallback, useState } from 'react';

/**
 * State remembered per browser (a convenience only; the app works the same without it).
 * Storage can be blocked (private mode), so every access is guarded.
 */
export function useStoredState<T extends string>(key: string, initial: () => T, allowed: readonly T[]) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key) as T | null;
      if (stored && allowed.includes(stored)) return stored;
    } catch {
      /* storage unavailable */
    }
    return initial();
  });
  const [explicit, setExplicit] = useState<boolean>(() => {
    try {
      return localStorage.getItem(key) != null;
    } catch {
      return false;
    }
  });

  const set = useCallback((next: T, remember = true) => {
    setValue(next);
    if (!remember) return;
    setExplicit(true);
    try {
      localStorage.setItem(key, next);
    } catch {
      /* storage unavailable */
    }
  }, [key]);

  return [value, set, explicit] as const;
}
