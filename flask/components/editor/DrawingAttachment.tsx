"use client";
import { X } from "lucide-react";
import type { DrawingContext, Stroke } from "./types";

type Props = { projectId: string; context: DrawingContext; strokes: Stroke[]; disabled: boolean; onView: () => void; onRemove: () => void };
const timestamp = (time: number) => {
  const tenths = Math.round(time * 10);
  return `${Math.floor(tenths / 600).toString().padStart(2, "0")}:${Math.floor(tenths / 10 % 60).toString().padStart(2, "0")}.${tenths % 10}`;
};

export function DrawingAttachment({ projectId, context, strokes, disabled, onView, onRemove }: Props) {
  const title = `${context.sceneName} · ${timestamp(context.time)}`;
  const query = new URLSearchParams({ start: String(context.time), exact: "1", v: context.revision || "" });
  if (context.checkpointId) query.set("checkpoint", context.checkpointId);
  return <div className="editor-drawing-attachment" role="group" aria-label={`Drawing attachment: ${title}`}>
    <button type="button" className="editor-drawing-preview" aria-label={`View drawing: ${title}`} onClick={onView}
      style={{ aspectRatio: `${context.width} / ${context.height}` }}>
      <img src={`/api/editor/projects/${projectId}/thumbnail?${query}`} alt="" />
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="Attached drawing">
        {strokes.map((stroke, index) => <polyline key={index} points={(stroke.points.length === 1 ? [stroke.points[0], { x: stroke.points[0].x + .00001, y: stroke.points[0].y }] : stroke.points).map((point) => `${point.x * 1000},${point.y * 1000}`).join(" ")}
          fill="none" stroke={stroke.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
      </svg>
    </button>
    <span className="editor-drawing-caption"><strong>{context.sceneName}</strong><small>{timestamp(context.time)}</small></span>
    <button type="button" className="editor-drawing-remove" aria-label="Remove drawing attachment" title="Remove drawing" disabled={disabled} onClick={onRemove}><X size={13} /></button>
  </div>;
}
