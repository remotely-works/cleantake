"use client";
import { Check, ChevronRight, LoaderCircle, Undo2, X } from "lucide-react";
import type { Checkpoint, Entry } from "./types";

export function AgentActivity({ entries, runId, versions, busy, onReview, onUndo, undoDisabled }: { entries: Entry[]; runId: string; versions: Checkpoint[]; busy: boolean; onReview: (id: string) => void; onUndo?: () => void; undoDisabled?: boolean }) {
  const tools = new Map(entries.filter((entry) => entry.runId === runId && entry.activity).map((entry) => [entry.activity!.id, entry.activity!]));
  const saved = versions.find((version) => version.runId === runId);
  const first = [...versions].reverse().find((version) => version.runId === runId);
  const version = saved && saved.id !== first?.id ? saved : null;
  if (!tools.size && !version) return null;
  return <details className="editor-agent-activity" open>
    <summary><ChevronRight size={12} /><span>{busy ? "Working" : version ? "Updated" : "Activity"}</span>{version && <button type="button" onClick={(event) => { event.preventDefault(); onReview(version.id); }}>{first && `v${versions.length - versions.indexOf(first)} → `}v{versions.length - versions.indexOf(version)}</button>}{onUndo && <button type="button" className="editor-turn-undo" aria-label="Undo this turn" title="Undo this turn and later changes" disabled={undoDisabled} onClick={(event) => { event.preventDefault(); onUndo(); }}><Undo2 size={13} /></button>}</summary>
    <div>{[...tools.values()].map((tool) => <details key={tool.id} className="editor-tool-call">
      <summary>{tool.state === "working" && busy ? <LoaderCircle size={12} className="editor-spin" /> : tool.state === "failed" ? <X size={12} /> : <Check size={12} />}<span>{tool.label}</span>{tool.details && <ChevronRight size={11} />}</summary>
      {tool.details && <pre>{tool.details}</pre>}
    </details>)}</div>
  </details>;
}
