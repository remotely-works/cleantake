"use client";
import { useState } from "react";
import { Check, Copy, Undo2 } from "lucide-react";

export function ChatResponseActions({ text, onUndo, undoDisabled, onError }: { text: string; onUndo?: () => void; undoDisabled: boolean; onError: (message: string) => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); }
    catch { onError("Could not copy the response. Select its text and copy it instead."); }
  }
  return <div className="editor-response-actions" aria-label="Response actions">
    <button type="button" aria-label="Copy response" title={copied ? "Copied" : "Copy response"} onClick={() => void copy()}>{copied ? <Check size={14} /> : <Copy size={14} />}</button>
    {copied && <span className="editor-visually-hidden" role="status">Response copied</span>}
    {onUndo && <button type="button" aria-label="Undo this turn" title="Undo this turn and later changes" disabled={undoDisabled} onClick={onUndo}><Undo2 size={14} /><span>Undo</span></button>}
  </div>;
}
