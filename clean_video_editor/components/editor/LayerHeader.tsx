"use client";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { validLayerName } from "@/lib/editor/layer-types.mjs";

type Props = {
  name?: string;
  pending: boolean;
  typeLabel: string;
  hidden: boolean;
  disabled: boolean;
  icon: ReactNode;
  onRename: (name: string) => Promise<void>;
  onToggle: () => void;
};

export function LayerHeader({ name, pending, typeLabel, hidden, disabled, icon, onRename, onToggle }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const active = useRef(false);
  const saving = useRef(false);
  const focus = useCallback((node: HTMLInputElement | null) => { node?.focus(); node?.select(); }, []);
  function start() {
    if (disabled) return;
    active.current = true;
    setDraft(name || "");
    setError("");
    setEditing(true);
  }
  async function save() {
    if (!active.current || saving.current) return;
    const value = draft.trim();
    if (value === name) { active.current = false; setEditing(false); return; }
    if (!validLayerName(value)) { setError("Use one word, up to 24 letters."); return; }
    saving.current = true;
    try { await onRename(value); active.current = false; setEditing(false); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not rename this layer."); }
    finally { saving.current = false; }
  }
  return <div className="editor-track-name" data-hidden={hidden}>
    <span title={typeLabel} className="editor-layer-icon">{icon}</span>
    {editing ? <form className="editor-layer-rename" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <input aria-label="Layer name" ref={focus} value={draft} maxLength={24} aria-invalid={Boolean(error)}
        title={error || "Enter to save · Escape to cancel"} onChange={(event) => { setDraft(event.target.value); setError(""); }}
        onBlur={() => void save()} onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") { event.preventDefault(); active.current = false; setEditing(false); setError(""); }
        }} />
      {error && <span className="editor-layer-name-error" role="alert">{error}</span>}
    </form> : <button type="button" className="editor-layer-name" disabled={disabled} onDoubleClick={start}
      onKeyDown={(event) => { if (["Enter", "F2"].includes(event.key)) { event.preventDefault(); start(); } }}
      title={`${name || typeLabel} · ${typeLabel} · Double-click to rename`}>{name || (pending ? "Naming…" : typeLabel)}</button>}
    <button type="button" className="editor-layer-eye" aria-label={`${hidden ? "Show" : "Hide"} ${name || typeLabel} layer`}
      title={`${hidden ? "Show" : "Hide"} in preview`} aria-pressed={hidden} onClick={onToggle}>
      {hidden ? <EyeOff size={13} /> : <Eye size={13} />}
    </button>
  </div>;
}
