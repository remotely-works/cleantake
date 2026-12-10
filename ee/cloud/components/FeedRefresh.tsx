"use client";
import { useCallback } from "react";
import { useRouter } from "next/navigation";

export function FeedRefresh() {
  const router = useRouter();
  const subscribe = useCallback((node: HTMLSpanElement | null) => {
    if (!node) return;
    const refresh = () => { if (!document.hidden) router.refresh(); };
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return <span hidden ref={subscribe} />;
}
