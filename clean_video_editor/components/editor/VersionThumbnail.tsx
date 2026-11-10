"use client";
import { useState, type PointerEvent } from "react";
import { LoaderCircle, MessageSquareMore } from "lucide-react";
import { scrubSheet, scrubFrameCount, scrubFrameTime } from "@/lib/editor/scrub-sheet.mjs";

type Props = {
  projectId: string;
  versionId: string;
  number: number;
  duration: number;
  selected: boolean;
  comments: number;
  onSelect: () => void;
};

const timestamp = (value: number) => `${Math.floor(value / 60).toString().padStart(2, "0")}:${Math.floor(value % 60).toString().padStart(2, "0")}`;

export function VersionThumbnail({ projectId, versionId, number, duration, selected, comments, onSelect }: Props) {
  const [requested, setRequested] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [frame, setFrame] = useState<number | null>(null);
  const base = `/api/editor/projects/${projectId}`;
  const sheetUrl = `${base}/scrub-sheet?checkpoint=${versionId}`;
  const previewing = ready && frame !== null;
  function point(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "touch" || !duration) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const progress = (event.clientX - bounds.left) / bounds.width;
    setRequested(true);
    setFrame(Math.max(0, Math.min(scrubFrameCount - 1, Math.floor(progress * scrubFrameCount))));
  }
  return <button className="editor-version-thumbnail" aria-label={`View version ${number}`} aria-pressed={selected}
    aria-description="Move across the thumbnail, or use the arrow keys, to preview this version."
    onClick={onSelect} onPointerEnter={point} onPointerMove={point} onPointerLeave={() => setFrame(null)}
    onFocus={() => { if (duration) { setRequested(true); setFrame(0); } }} onBlur={() => setFrame(null)}
    onKeyDown={(event) => {
      if (!duration || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      setRequested(true);
      setFrame((current) => event.key === "Home" ? 0 : event.key === "End" ? scrubFrameCount - 1
        : Math.max(0, Math.min(scrubFrameCount - 1, (current ?? 0) + (event.key === "ArrowRight" ? 1 : -1))));
    }}>
    <img src={`${base}/thumbnail?checkpoint=${versionId}`} alt={`Version ${number} preview`} loading="lazy" />
    {requested && <span className="editor-version-scrub" aria-hidden="true" hidden={!previewing} data-frame={previewing ? frame : undefined}>
      <img src={sheetUrl} alt="" onLoad={() => setReady(true)} onError={() => setFailed(true)} style={{
        position: "absolute", maxWidth: "none",
        width: `${scrubSheet.columns * 100}%`, height: `${scrubSheet.rows * 100}%`,
        left: `${-((frame ?? 0) % scrubSheet.columns) * 100}%`, top: `${-Math.floor((frame ?? 0) / scrubSheet.columns) * 100}%`,
      }} />
    </span>}
    {requested && !ready && !failed && frame !== null && <span className="editor-version-scrub-loading" role="status" aria-label="Preparing preview"><LoaderCircle size={12} className="editor-spin" /></span>}
    {previewing && <>
      <span className="editor-version-scrub-progress" aria-hidden="true" style={{ width: `${frame * 100 / (scrubFrameCount - 1)}%` }} />
    </>}
    <span className="editor-version-duration">{previewing ? `${timestamp(scrubFrameTime(duration, frame))} / ` : ""}{timestamp(duration)}</span>
    {comments > 0 && <span className="editor-version-comments"><MessageSquareMore size={12} />{comments}</span>}
  </button>;
}
