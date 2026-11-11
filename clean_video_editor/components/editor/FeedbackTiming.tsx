"use client";
import { useState } from "react";

export type FeedbackAnchor = "time" | "range" | "general";
export const formatFeedbackTime = (value: number) => {
  const tenths = Math.round(value * 10);
  return `${Math.floor(tenths / 600)}:${Math.floor(tenths / 10 % 60).toString().padStart(2, "0")}${tenths % 10 ? `.${tenths % 10}` : ""}`;
};
export function parseFeedbackTime(value: string) {
  if (!/^\d+(?::\d{1,2}){0,2}(?:\.\d+)?$/.test(value.trim())) return null;
  const parts = value.trim().split(":").map(Number);
  if (parts.slice(1).some((part) => part >= 60)) return null;
  return parts.reduce((total, part) => total * 60 + part, 0);
}
function TimeInput({ label, value, max, disabled, onChange, onError }: {
  label: string; value: number; max: number; disabled: boolean; onChange: (value: number) => boolean; onError: (message: string) => void;
}) {
  const [text, setText] = useState(formatFeedbackTime(value));
  const [previous, setPrevious] = useState(value);
  if (previous !== value) { setPrevious(value); setText(formatFeedbackTime(value)); }
  function commit() {
    const parsed = parseFeedbackTime(text);
    if (parsed === null || !Number.isFinite(parsed) || parsed < 0 || parsed > max) {
      onError(`Enter a time between 0:00 and ${formatFeedbackTime(max)}.`);
      setText(formatFeedbackTime(value));
    } else if (onChange(parsed)) { setText(formatFeedbackTime(parsed)); onError(""); }
    else setText(formatFeedbackTime(value));
  }
  return <input aria-label={label} title={label} inputMode="decimal" value={text} disabled={disabled}
    onFocus={(event) => event.currentTarget.select()} onChange={(event) => setText(event.target.value)} onBlur={commit}
    onKeyDown={(event) => {
      if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); }
      if (event.key === "Escape") { event.preventDefault(); setText(formatFeedbackTime(value)); }
    }} />;
}
export function FeedbackTiming({ anchor, start, end, duration, disabled, onChange, onError }: {
  anchor: FeedbackAnchor; start: number; end: number; duration: number; disabled: boolean;
  onChange: (anchor: FeedbackAnchor, start: number, end: number) => void; onError: (message: string) => void;
}) {
  return <div className="feedback-timing" aria-label="Comment timing">
    <select aria-label="Comment timing" value={anchor} disabled={disabled} onChange={(event) => {
      const kind = event.target.value as FeedbackAnchor;
      const nextStart = kind === "range" ? Math.min(start, Math.max(0, duration - 1)) : start;
      onChange(kind, nextStart, kind === "range" ? Math.min(duration, nextStart + 5) : end);
    }}><option value="time">Time</option><option value="range">Range</option><option value="general">General</option></select>
    {anchor !== "general" && <TimeInput label={anchor === "range" ? "Comment range start" : "Comment timestamp"} value={start} max={duration} disabled={disabled} onError={onError}
      onChange={(value) => {
        if (anchor === "range" && value >= duration) { onError("The range must end after it starts."); return false; }
        onChange(anchor, value, anchor === "range" ? Math.min(duration, Math.max(end, value + 1 / 30)) : end);
        return true;
      }} />}
    {anchor === "range" && <><span>–</span><TimeInput label="Comment range end" value={end} max={duration} disabled={disabled} onError={onError}
      onChange={(value) => {
        if (value <= start) { onError("The range must end after it starts."); return false; }
        onChange(anchor, start, value); return true;
      }} /></>}
  </div>;
}
