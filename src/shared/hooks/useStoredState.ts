import { useCallback, useState } from "react";

function read<T>(key: string, isValid: (value: unknown) => value is T): T | undefined {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw === null ? undefined : JSON.parse(raw);
    return isValid(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A small choice remembered per browser (a chart type, a selected metric). Storage may be missing
 * (private mode, server render) or hold an outdated value, so anything that fails `isValid`
 * falls back to the default.
 */
export function useStoredState<T>(
  key: string | undefined,
  fallback: T,
  isValid: (value: unknown) => value is T,
) {
  const [value, setValue] = useState<T>(() => (key ? read(key, isValid) : undefined) ?? fallback);

  const update = useCallback(
    (next: T) => {
      setValue(next);
      if (!key) return;
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Keep the choice for this visit only.
      }
    },
    [key],
  );

  return [value, update] as const;
}
