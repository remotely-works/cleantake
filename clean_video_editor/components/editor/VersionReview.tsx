"use client";
import { X } from "lucide-react";
import type { VersionChange, VersionDiff } from "./types";

type Props = { diff: VersionDiff; change?: VersionChange; side: "before" | "after"; beforeNumber: number; afterNumber: number; onSide: (side: "before" | "after") => void; onClose: () => void };
export function VersionReview({ diff, change, side, beforeNumber, afterNumber, onSide, onClose }: Props) {
  const target = change?.[side];
  const source = target?.source || change?.properties[0]?.source;
  return <div className="editor-version-review" aria-label="Review version changes">
    <div className="editor-review-toggle">
      <button disabled={!diff.beforeId} aria-pressed={side === "before"} onClick={() => onSide("before")}>Before · v{beforeNumber}</button>
      <button aria-pressed={side === "after"} onClick={() => onSide("after")}>After · v{afterNumber}</button>
    </div>
    {change && <div className="editor-review-target" data-diff-status={change.status}>
      <strong>{change.sceneName && change.sceneName !== change.name ? change.sceneName + " / " : ""}{change.name}</strong>
      <small>{!target && change.kind !== "file" ? `${side === "before" ? "Added in After" : "Removed from After"} · ` : ""}{source && `${source.file}:${source.line}`}</small>
    </div>}
    <div className="editor-diff-legend" aria-label="Change colors"><span data-diff-status="modified">Changed</span><span data-diff-status="added">Added</span><span data-diff-status="removed">Removed</span></div>
    <button className="editor-review-close" aria-label="Close version comparison" onClick={onClose}><X size={15} /></button>
  </div>;
}
