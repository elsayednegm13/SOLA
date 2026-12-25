'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const DEFAULT_SAVED_DURATION_MS = 1800;

export function useSavedFeedback() {
  const [savedKeys, setSavedKeys] = useState<Record<string, boolean>>({});
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const markSaved = useCallback((key: string, durationMs = DEFAULT_SAVED_DURATION_MS) => {
    const existing = timersRef.current.get(key);
    if (existing !== undefined) {
      clearTimeout(existing);
    }

    setSavedKeys((prev) => (prev[key] ? prev : { ...prev, [key]: true }));

    const timer = setTimeout(() => {
      timersRef.current.delete(key);
      setSavedKeys((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }, durationMs);

    timersRef.current.set(key, timer);
  }, []);

  const isSaved = useCallback((key: string) => Boolean(savedKeys[key]), [savedKeys]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  return { markSaved, isSaved };
}
