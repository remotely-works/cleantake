"use client";
import { useCallback, useState } from "react";
import { ArrowUp, X } from "lucide-react";
import type { Selection } from "./types";

type Props = {
  selection: Selection | null;
  sceneName?: string;
  range: { start: number; end: number } | null;
  frame: HTMLIFrameElement | null;
  disabled: boolean;
  onSubmit: (text: string) => Promise<boolean>;
  onClose: () => void;
};
const stamp = (time: number) => `${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, "0")}`;
export function InlineEdit({ selection, sceneName, range, frame, disabled, onSubmit, onClose }: Props) {
  const [text, setText] = useState("");
  const focusInput = useCallback((node: HTMLTextAreaElement | null) => { node?.focus({ preventScroll: true }); }, []);
  function position(node: HTMLFormElement | null) {
    if (!node || !frame) return;
    const stage = node.closest<HTMLElement>(".editor-stage")!;
    const update = () => {
      const bounds = stage.getBoundingClientRect();
      const picture = frame.getBoundingClientRect();
      node.style.maxWidth = `${Math.max(150, bounds.width - 24)}px`;
      const width = node.offsetWidth, height = node.offsetHeight;
      const box = selection?.box;
      const left = box ? picture.left - bounds.left + box.x * picture.width : bounds.width - width - 12;
      const bottom = box ? picture.top - bounds.top + (box.y + box.height) * picture.height : bounds.height - height - 20;
      const above = box ? picture.top - bounds.top + box.y * picture.height - height - 10 : bottom;
      node.style.left = `${Math.max(12, Math.min(left, bounds.width - width - 12))}px`;
      node.style.top = `${Math.max(12, Math.min(bottom + height + 10 < bounds.height ? bottom + 10 : above, bounds.height - height - 12))}px`;
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    observer.observe(frame);
    observer.observe(node);
    return () => observer.disconnect();
  }
  async function submit() {
    if (text.trim() && !disabled && await onSubmit(text.trim())) setText("");
  }
  return <form className="editor-inline-edit" ref={position} aria-label="Edit selected content"
    onSubmit={(event) => { event.preventDefault(); void submit(); }}
    onPointerDown={(event) => event.stopPropagation()}
    onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onClose(); } }}>
    <header><span>{sceneName && sceneName !== selection?.name && <small>{sceneName} / </small>}{selection?.name || "Selected range"}</span><button type="button" aria-label="Close inline edit" disabled={disabled} onClick={onClose}><X size={13} /></button></header>
    {range && <small className="editor-inline-range">{stamp(range.start)}–{stamp(range.end)}</small>}
    <div><textarea ref={focusInput} aria-label="Describe inline edit" value={text} rows={2} placeholder={range ? "What should change in this range?" : "What should change here?"} disabled={disabled}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void submit(); } }} />
      <button type="submit" aria-label="Apply inline edit" title="Apply inline edit" disabled={disabled || !text.trim()}><ArrowUp size={16} /></button></div>
  </form>;
}
