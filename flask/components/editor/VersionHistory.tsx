"use client";
import { Check, ChevronDown, Clock3, Code2, MessageSquareMore } from "lucide-react";
import { Menu, MenuItem } from "../product/ui";
import { VersionChanges } from "./VersionChanges";
import type { Checkpoint, Entry, VersionDiff } from "./types";

type Props = {
  projectId: string;
  versions: Checkpoint[];
  messages: Entry[];
  currentId?: string;
  selectedId?: string | null;
  busy: boolean;
  onSelect: (id: string | null) => void;
  diffs: Map<string, VersionDiff>;
  loading: Map<string, unknown>;
  review?: { versionId: string; changeId: string };
  onLoadChanges: (id: string) => void;
  onCompare: (id: string, changeId?: string) => void;
  onChatCompare: (id: string) => void;
  onRestore: (id: string) => void;
};
const duration = (value = 0) => `${Math.floor(value / 60).toString().padStart(2, "0")}:${Math.floor(value % 60).toString().padStart(2, "0")}`;
function age(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (!minutes) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}
export function VersionHistory({ projectId, versions, messages, currentId, selectedId, busy, diffs, loading, review, onLoadChanges, onSelect, onCompare, onChatCompare, onRestore }: Props) {
  const currentIndex = versions.findIndex((version) => version.id === currentId);
  const currentNumber = currentIndex < 0 ? null : versions.length - currentIndex;
  return (
    <aside className="editor-right editor-history-panel" aria-label="Version history">
      <div className="editor-panel-title editor-versions-title">
        <div className="editor-versions-heading">
          <h2>Versions</h2>
          {currentNumber !== null && <span className="editor-current-version" aria-label="Current version">Current · v{currentNumber}</span>}
        </div>
        {selectedId && <button onClick={() => onSelect(null)}>Back to current</button>}
      </div>
      <div className="editor-history-list">
        {!versions.length && <p className="editor-history-empty">No saved versions yet.</p>}
        {versions.map((version, index) => {
          const number = versions.length - index;
          const selected = (selectedId || currentId) === version.id;
          const current = currentId === version.id;
          const comments = messages.filter((message) => message.role === "comment" && message.revision && version.signature?.startsWith(message.revision)).length;
          return (
            <article className={`editor-version-row ${selected ? "selected" : ""}`} key={version.id} data-version-id={version.id}>
              <button className="editor-version-select" aria-label={`Select version ${number}`} aria-pressed={selected} onClick={() => onSelect(current ? null : version.id)}>
                {selected && <Check size={13} />}
              </button>
              <div className="editor-version-card">
                <div className="editor-version-top">
                  <span className="editor-version-number">v{number}</span>
                  {current && <span className="editor-version-current">Current</span>}
                  <time dateTime={version.at} title={new Date(version.at).toLocaleString()}><Clock3 size={12} />{age(version.at)}</time>
                </div>
                <button className="editor-version-thumbnail" aria-label={`View version ${number}`} aria-pressed={selected} onClick={() => onSelect(current ? null : version.id)}>
                  <img src={`/api/editor/projects/${projectId}/thumbnail?checkpoint=${version.id}`} alt={`Version ${number} preview`} loading="lazy" />
                  <span className="editor-version-duration">{duration(version.duration)}</span>
                  {comments > 0 && <span className="editor-version-comments"><MessageSquareMore size={12} />{comments}</span>}
                </button>
                <VersionChanges versionId={version.id} previousNumber={number - 1} initialOpen={current}
                  diff={diffs.get(version.id)} loading={loading.has(version.id)} activeId={review?.versionId === version.id ? review.changeId : undefined}
                  onLoad={onLoadChanges} onReview={onCompare} />
                <div className="editor-version-actions">
                  <details className="editor-version-context">
                    <summary><Code2 size={13} />Code and context<ChevronDown size={12} /></summary>
                    <p>{version.label}</p>
                    {version.brief?.text && <p>{version.brief.text}</p>}
                    {Boolean(version.brief?.choices.length) && <div className="editor-version-choices"><small>Protected choices for this version</small>{version.brief!.choices.map((choice) => <p key={choice.id}>{choice.text}</p>)}</div>}
                    <dl><dt>Engine</dt><dd>HyperFrames {version.engineVersion || "—"}</dd><dt>Source</dt><dd>{version.signature?.slice(0, 12) || version.id}</dd></dl>
                  </details>
                  <Menu label="" title={`Version ${number} options`} className="editor-version-menu">
                    <MenuItem icon="Play" onClick={() => onSelect(current ? null : version.id)}>View version</MenuItem>
                    <MenuItem icon="Video" onClick={() => onCompare(version.id)}>Review changes</MenuItem>
                    <MenuItem icon="Video" disabled={busy || current} onClick={() => onChatCompare(version.id)}>Compare in chat</MenuItem>
                    <MenuItem icon="Undo2" disabled={busy || current} onClick={() => onRestore(version.id)}>Restore</MenuItem>
                  </Menu>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </aside>
  );
}
