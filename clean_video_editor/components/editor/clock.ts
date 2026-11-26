"use client";
import { useSyncExternalStore } from "react";

const minute = 60_000;
const subscribeNever = () => () => {};

function subscribeMinute(update: () => void) {
  const id = setInterval(update, 15_000);
  return () => clearInterval(id);
}

/**
 * Reports whether the component renders in the hydrated browser.
 * It is `false` on the server and during hydration, so locale- and time-zone-dependent text
 * can render only after hydration and never mismatch the server HTML.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribeNever, () => true, () => false);
}

/**
 * Returns the current time in epoch milliseconds, rounded down to the minute.
 * It is `null` on the server and during hydration. After hydration it re-renders the caller
 * when the minute changes, which keeps relative ages such as "5m ago" current.
 */
export function useMinute(): number | null {
  return useSyncExternalStore(subscribeMinute, () => Math.floor(Date.now() / minute) * minute, () => null);
}
