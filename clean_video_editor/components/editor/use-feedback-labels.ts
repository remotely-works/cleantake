"use client";
import { useCallback, useRef, useState } from "react";

export type SuggestLabels = (text: string, signal: AbortSignal) => Promise<string[]>;

export function useFeedbackLabels(suggest?: SuggestLabels) {
  const [tags, setTags] = useState<string[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "unavailable">("idle");
  const [mode, setMode] = useState<"jev-auto" | "manual">("jev-auto");
  const manual = useRef(false);
  const draft = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const request = useRef<AbortController | null>(null);
  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    request.current?.abort();
    timer.current = null;
    request.current = null;
  }, []);
  const bind = useCallback((node: HTMLDivElement | null) => {
    if (!node) cancel();
  }, [cancel]);
  function toggleTag(id: string) {
    cancel();
    manual.current = true;
    setMode("manual");
    setStatus("idle");
    setTags((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  }
  function updateText(text: string) {
    const value = text.trim();
    if (value === draft.current) return;
    draft.current = value;
    cancel();
    setStatus("idle");
    if (manual.current) return;
    if (!suggest || value.length < 4) {
      setTags([]); return;
    }
    timer.current = setTimeout(async () => {
      const controller = new AbortController();
      request.current = controller;
      setStatus("loading");
      try {
        const result = await suggest(value, controller.signal);
        if (controller.signal.aborted || request.current !== controller) return;
        setTags(result.filter((id) => id !== "done"));
        setStatus("idle");
      } catch {
        if (controller.signal.aborted || request.current !== controller) return;
        setTags([]); setStatus("unavailable");
      }
    }, 700);
  }
  function reset() {
    cancel(); draft.current = ""; manual.current = false;
    setTags([]); setStatus("idle"); setMode("jev-auto");
  }
  return { tags, status, mode, toggleTag, updateText, reset, bind };
}
