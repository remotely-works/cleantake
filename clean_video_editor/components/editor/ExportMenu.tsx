"use client";
import { useRef, useState } from "react";
import { Check, Copy, Download, FileVideo, LoaderCircle, X } from "lucide-react";

type Props = {
  projectId: string;
  ready: boolean;
  rendering: boolean;
  disabled: boolean;
  failed: boolean;
  onRender: () => Promise<boolean>;
  onCopy: () => Promise<boolean>;
  onCancel: () => void;
};

export function ExportMenu({ projectId, ready, rendering, disabled, failed, onRender, onCopy, onCancel }: Props) {
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [position, setPosition] = useState({ left: 0, bottom: 0 });
  const working = starting || rendering;
  async function render() {
    setError("");
    setStarting(true);
    try { if (!await onRender()) setError("Could not start the export. Try again."); }
    finally { setStarting(false); }
  }
  return <div className="editor-export-control">
    <button className="editor-export-trigger" aria-label="Export" aria-expanded={open} aria-controls="editor-export-menu" data-nav-label="Export" data-nav-description="Render the current video, then copy or download the MP4." disabled={disabled}
      onClick={(event) => {
        if (menu.current?.matches(":popover-open")) { menu.current.hidePopover(); return; }
        const box = event.currentTarget.getBoundingClientRect();
        setPosition({ left: Math.min(box.right + 12, innerWidth - 276), bottom: Math.max(12, innerHeight - box.bottom) });
        setCopied(false);
        setError("");
        menu.current?.showPopover();
        if (!ready && !working) void render();
      }}><Download size={21} strokeWidth={1.6} /></button>
    <div ref={menu} id="editor-export-menu" className="editor-export-menu" popover="auto" role="dialog" aria-label="Export video" style={position} onToggle={(event) => setOpen(event.newState === "open")}>
      <header><strong>Export video</strong><button type="button" aria-label="Close export" onClick={() => menu.current?.hidePopover()}><X size={14} /></button></header>
      {working ? <>
        <p className="editor-export-status" role="status"><LoaderCircle size={15} className="editor-spin" />Rendering MP4…</p>
        <button type="button" className="editor-export-cancel" disabled={starting} onClick={onCancel}>Cancel export</button>
      </> : ready ? <>
        <p className="editor-export-status" role="status"><Check size={15} />MP4 ready</p>
        <a href={`/api/editor/projects/${projectId}/download`} onClick={() => menu.current?.hidePopover()}><Download size={15} />Download MP4</a>
        <button type="button" disabled={copying} onClick={async () => {
          setCopying(true);
          setError("");
          try { if (await onCopy()) setCopied(true); else setError("Could not copy the MP4. Try again."); }
          finally { setCopying(false); }
        }}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : copying ? "Copying…" : "Copy MP4"}</button>
      </> : <>
        <p>{error || (failed ? "Export did not finish. Try again when you’re ready." : "Render the latest version to get an MP4.")}</p>
        <button type="button" disabled={disabled} onClick={() => void render()}><FileVideo size={15} />Render MP4</button>
      </>}
      {ready && error && <p role="alert">{error}</p>}
    </div>
  </div>;
}
