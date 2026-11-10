"use client";
import { useState } from "react";
import { ChevronDown, Plus, Minus, Pencil } from "lucide-react";
import type { VersionChange, VersionDiff } from "./types";

const statusNames = { modified: "Changed", added: "Added", removed: "Removed" };
const icons = { modified: Pencil, added: Plus, removed: Minus };
function value(property: string, text: string | null) {
  if (text === null) return "—";
  if (property === "data-track-index") return `Layer ${Number(text) + 1}`;
  if (["data-start", "data-duration", "data-end", "data-playback-start"].includes(property)) return `${Number(Number(text).toFixed(2))}s`;
  return text;
}
export function ChangeProperties({ change }: { change: VersionChange }) {
  return <div className="editor-change-properties">
    {change.properties.slice(0, 3).map((item) => <span key={item.property} data-property={item.property}>
      <span>{item.label}</span><span className="editor-change-values"><del>{value(item.property, item.before)}</del><span>→</span><ins>{value(item.property, item.after)}</ins></span>
    </span>)}
    {change.properties.length > 3 && <small>+{change.properties.length - 3} more in source</small>}
  </div>;
}
type Props = {
  versionId: string;
  previousNumber: number;
  initialOpen: boolean;
  diff?: VersionDiff;
  loading: boolean;
  activeId?: string;
  onLoad: (id: string) => void;
  onReview: (id: string, changeId?: string) => void;
};
export function VersionChanges({ versionId, previousNumber, initialOpen, diff, loading, activeId, onLoad, onReview }: Props) {
  const [open, setOpen] = useState(initialOpen);
  return <details className="editor-version-changes" open={open} onToggle={(event) => {
    const next = event.currentTarget.open;
    setOpen(next);
    if (next && !diff && !loading) onLoad(versionId);
  }}>
    <summary>Changes{previousNumber > 0 && <span>from v{previousNumber}</span>}<ChevronDown size={12} /></summary>
    {loading && <p className="editor-change-empty">Reading saved sources…</p>}
    {!loading && !diff && <button type="button" onClick={() => onLoad(versionId)}>Load changes</button>}
    {diff && <>
      {!diff.changes.length && <p className="editor-change-empty">{diff.summary}</p>}
      <div className="editor-change-list">
        {diff.changes.map((change) => {
          const Icon = icons[change.status];
          const compact = change.properties.length <= 2 && change.properties.every((item) => !["text", "content", "source"].includes(item.property) && (item.before?.length || 0) + (item.after?.length || 0) <= 40);
          return <button key={change.id} type="button" className={`editor-source-change${compact ? " compact" : ""}`} data-diff-status={change.status} aria-pressed={activeId === change.id}
            aria-label={`Review ${statusNames[change.status].toLowerCase()}: ${change.sceneName && change.sceneName !== change.name ? change.sceneName + " / " : ""}${change.name}`}
            onClick={() => onReview(versionId, change.id)}>
            <div className="editor-change-name"><Icon size={12} /><span>{change.sceneName && change.sceneName !== change.name && <small>{change.sceneName} / </small>}{change.name}</span>{(!compact || change.status !== "modified") && <small>{statusNames[change.status]}</small>}</div>
            <ChangeProperties change={change} />
          </button>;
        })}
      </div>
      {diff.files.length > 0 && <details className="editor-source-diff"><summary>Source diff · {diff.files.length} {diff.files.length === 1 ? "file" : "files"}</summary>
        {diff.files.map((file) => <div key={file.file}>
          <strong>{file.file}</strong>
          {file.truncated && <p>Showing the first 40,000 characters of this diff.</p>}
          {file.patch ? <pre>{file.patch.split("\n").map((line, index) => <span key={index} data-line-kind={line.startsWith("+") ? "added" : line.startsWith("-") ? "removed" : line.startsWith("@@") ? "location" : "context"}>{line}{"\n"}</span>)}</pre> : <p>{file.binary ? "Media contents" : "Source"} {file.status}</p>}
        </div>)}
      </details>}
    </>}
  </details>;
}
