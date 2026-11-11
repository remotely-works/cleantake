"use client";
import { useCallback, useSyncExternalStore } from "react";

export function useStoredString(key: string, fallback: string) {
  const subscribe = useCallback(
    (changed: () => void) => {
      const listener = (event: Event) => {
        if (
          !(event instanceof StorageEvent) ||
          event.key === key ||
          event.key === null
        )
          changed();
      };
      window.addEventListener("storage", listener);
      window.addEventListener("clean-video-preference", listener);
      return () => {
        window.removeEventListener("storage", listener);
        window.removeEventListener("clean-video-preference", listener);
      };
    },
    [key],
  );
  const value = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key) || fallback;
      } catch {
        return fallback;
      }
    },
    () => fallback,
  );
  const setValue = (next: string) => {
    localStorage.setItem(key, next);
    window.dispatchEvent(new Event("clean-video-preference"));
  };
  return [value, setValue] as const;
}
