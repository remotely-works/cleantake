"use client";
import { useRef, useState } from "react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";
import { Check, Redo2, Trash2, Undo2 } from "lucide-react";
import type { Stroke } from "./types";

type Props = {
  children: ReactNode;
  style: CSSProperties;
  drawing: boolean;
  disabled: boolean;
  strokes: Stroke[];
  onChange: (strokes: Stroke[]) => void;
  onDrawingChange: (drawing: boolean) => void;
};
const colors = [
  { name: "Blue", value: "#009cff" },
  { name: "Green", value: "#24d956" },
  { name: "Yellow", value: "#ffd600" },
  { name: "Red", value: "#ff453a" },
  { name: "White", value: "#ffffff" },
];

export function AnnotatedPreview(props: Props) {
  const [color, setColor] = useState("#ffffff");
  const [redo, setRedo] = useState<{ base: Stroke[]; snapshots: Stroke[][] } | null>(null);
  const active = useRef<{ before: Stroke[]; stroke: Stroke } | null>(null);
  const redoSteps = redo?.base === props.strokes ? redo.snapshots : [];
  function point(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)),
      y: Math.max(0, Math.min(1, (event.clientY - box.top) / box.height)),
    };
  }
  function undo() {
    const next = props.strokes.slice(0, -1);
    setRedo({ base: next, snapshots: [props.strokes, ...redoSteps] });
    props.onChange(next);
  }
  function redoStroke() {
    const [next, ...remaining] = redoSteps;
    if (!next) return;
    setRedo({ base: next, snapshots: remaining });
    props.onChange(next);
  }
  return (
    <>
    <div className="editor-preview-frame" style={{ ...props.style, transform: undefined }}>
      <div className="editor-picture" style={{ transform: props.style.transform }}>
        {props.children}
        <svg className={`editor-drawing ${props.drawing ? "is-drawing" : ""}`}
          aria-label="Draw on video" viewBox="0 0 1000 1000" preserveAspectRatio="none"
          style={{ pointerEvents: props.drawing && !props.disabled ? "auto" : "none" }}
          onPointerDown={(event) => {
            if (event.button !== 0 || props.disabled) return;
            event.stopPropagation();
            event.currentTarget.setPointerCapture(event.pointerId);
            const stroke = { color, points: [point(event)] };
            active.current = { before: props.strokes, stroke };
            setRedo(null);
            props.onChange([...props.strokes, stroke]);
          }}
          onPointerMove={(event) => {
            const gesture = active.current;
            if (!gesture || props.disabled) return;
            gesture.stroke = { ...gesture.stroke, points: [...gesture.stroke.points, point(event)] };
            props.onChange([...gesture.before, gesture.stroke]);
          }}
          onPointerUp={() => { active.current = null; }}
          onPointerCancel={() => {
            if (active.current) props.onChange(active.current.before);
            active.current = null;
          }}
          onLostPointerCapture={() => { active.current = null; }}>
          {props.strokes.map((stroke, index) => (
            <polyline key={index} data-annotation-stroke=""
              points={(stroke.points.length === 1
                ? [stroke.points[0], { x: stroke.points[0].x + 0.00001, y: stroke.points[0].y }]
                : stroke.points).map((p) => `${p.x * 1000},${p.y * 1000}`).join(" ")}
              fill="none" stroke={stroke.color} strokeWidth="3"
              strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
      </div>
    </div>
      {props.drawing && (
        <div className="editor-annotation-tools" id="editor-annotation-tools"
          role="toolbar" aria-label="Annotation tools" onPointerDown={(event) => event.stopPropagation()}>
            <span className="editor-pen"><img src="/images/recorder-pen.svg" alt="" /></span>
            <div className="editor-pen-colors" role="group" aria-label="Pen colors">
              {colors.map((item) => (
                <button key={item.value} type="button" className="editor-pen-color"
                  aria-label={`${item.name} pen`} title={`${item.name} pen`} aria-pressed={color === item.value}
                  style={{ background: item.value }} disabled={props.disabled} onClick={() => setColor(item.value)} />
              ))}
            </div>
            <span className="editor-tool-divider" />
            <button type="button" aria-label="Undo drawing" title="Undo drawing" disabled={props.disabled || !props.strokes.length} onClick={undo}><Undo2 size={16} /></button>
            <button type="button" aria-label="Redo drawing" title="Redo drawing" disabled={props.disabled || !redoSteps.length} onClick={redoStroke}><Redo2 size={16} /></button>
            <button type="button" aria-label="Clear drawing" title="Clear drawing" disabled={props.disabled || !props.strokes.length}
              onClick={() => {
                const next: Stroke[] = [];
                setRedo({ base: next, snapshots: [props.strokes] });
                props.onChange(next);
              }}><Trash2 size={16} /></button>
            <button type="button" className="editor-drawing-done" aria-label="Done drawing" title="Done drawing" onClick={() => props.onDrawingChange(false)}><Check size={16} /></button>
        </div>
      )}
    </>
  );
}
