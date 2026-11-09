"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import { ArrowUp, Clock3, Download, Paperclip, History, MessageSquareMore, NotebookPen, Sparkles, Mic, PanelRightClose, PanelRightOpen, Pencil, Square, X } from "lucide-react";
import { ChatInput } from "./ChatInput";
import { referenceChoices, assetReference, referenceNames } from "./chat-references";
import { EditorStore } from "./store";
import { PlaybackToolbar } from "./PlaybackToolbar";
import { VersionHistory } from "./VersionHistory";
import { Timeline } from "./Timeline";
import { EditorBreadcrumbs } from "./EditorBreadcrumbs";
import { FeedbackComposer } from "./FeedbackComposer";
import { Markdown } from "../product/markdown";
import defaultLabels from "@/lib/product/default-labels.json";
import { AnnotatedPreview } from "./AnnotatedPreview";
import type { EditorState, ElementInfo, Stroke, ChatReference } from "./types";
import "./editor.css";
const stamp = (t: number) =>
  `${Math.floor(t / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(t % 60)
    .toString()
    .padStart(2, "0")}.${Math.floor((t % 1) * 10)}`;
export function Editor({ initial }: { initial: EditorState }) {
  const [store] = useState(() => new EditorStore(initial));
  useSyncExternalStore(store.subscribe, store.getSnapshot, () => 0);
  const data = store.data;
  const preview = store.preview;
  const viewingHistory = Boolean(store.viewedCheckpoint);
  const [panel, setPanel] = useState<"chat" | "history" | "feedback" | "annotations" | null>("chat");
  const [prompt, setPrompt] = useState("");
  const [compare, setCompare] = useState("");
  const [sharing, setSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [references, setReferences] = useState<ChatReference[]>([]);
  const [uploading, setUploading] = useState(false);
  const [rangeEnd, setRangeEnd] = useState("");
  const [drawing, setDrawing] = useState(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [zoom, setZoom] = useState(1);
  const [timelineZoom, setTimelineZoom] = useState(25);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [feedbackReplyTo, setFeedbackReplyTo] = useState<string | null>(null);
  const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
  const [recording, setRecording] = useState<string | null>(null);
  const panAnchor = useRef<{ x: number; y: number } | null>(null);
  const recordingChunks = useRef<Blob[]>([]);
  const upload = useRef<HTMLInputElement>(null);
  const choices = referenceChoices(data);
  const usedReferences = references.filter((reference) => prompt.includes(reference.token));
  const scenes = preview.scenes || [];
  const scene =
    scenes.find(
      (s) => store.time >= s.start && store.time < s.start + s.duration,
    ) ||
    scenes[0];
  const duration = preview.duration || 30;
  const timelineSeconds = timelineZoom <= 25
    ? 40 * (Math.max(duration, 160) / 40) ** ((25 - timelineZoom) / 25)
    : 40 / 2 ** ((timelineZoom - 25) / 12.5);
  const edit = store.mode === "edit";
  function openPanel(next: typeof panel) {
    setPanel(next);
    if (next === "chat" || next === "feedback") store.setMode(next === "chat" ? "edit" : "feedback");
  }
  const unresolved = data.messages.filter(
    (m) =>
      m.role === "comment" &&
      !data.messages.some(
        (r) => r.role === "resolution" && r.commentId === m.id && r.resolved,
      ),
  );
  const visible = edit
    ? data.messages.filter((m) => ["user", "assistant"].includes(m.role))
    : unresolved;
  async function submit() {
    if (edit && viewingHistory) return;
    if (!prompt.trim() && !recording) return;
    const selection = {
      ...store.selection,
      name: store.selection?.name || "Whole video",
      time: store.time,
      ...(rangeEnd ? { end: Number(rangeEnd) } : {}),
    };
    const body = {
      text: prompt.trim(),
      selection,
      strokes,
      recording,
      replyTo,
      references: usedReferences,
    };
    const result = await store.act(
      edit ? (data.busy ? "steer" : "run") : "comments",
      body,
    );
    if (result) {
      setPrompt("");
      setReferences([]);
      changeStrokes([]);
      setRecording(null);
      setReplyTo(null);
    }
  }
  function frame(node: HTMLIFrameElement | null) {
    store.setFrame(node);
  }
  async function record() {
    if (recorder) {
      recorder.stop();
      setRecorder(null);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const next = new MediaRecorder(stream);
      recordingChunks.current = [];
      next.ondataavailable = (e) => recordingChunks.current.push(e.data);
      next.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        try {
          const file = new File(
            recordingChunks.current,
            ["feedback.webm"].join(""),
            { type: "audio/webm" },
          );
          const saved = await store.upload(file, true);
          setRecording(saved.path);
          if (saved.transcript) {
            const transcript = saved.transcript;
            setPrompt((current) =>
              current ? current + "\n" + transcript : transcript,
            );
          }
          if (saved.warning) {
            store.setError(saved.warning);
            store.emit();
          }
        } catch (error) {
          store.setError(String(error));
          store.emit();
        }
      };
      next.start();
      setRecorder(next);
    } catch (error) {
      store.setError(String(error));
      store.emit();
    }
  }
  function changeStrokes(next: Stroke[]) {
    setStrokes(next);
    store.setReviewStrokes(next);
  }
  function selectElement(el: ElementInfo) {
    store.select(el);
  }
  function selectScene(item: NonNullable<EditorState["preview"]["scenes"]>[number]) {
    store.select({
      id: "scene:" + item.id,
      name: item.name,
      sceneId: item.id,
      start: item.start,
      selector: '[data-composition-id="' + item.id + '"]',
    });
  }
  async function createShare(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await store.act("shares", {
      access: form.get("access"),
      password: form.get("password"),
      expiresAt: form.get("expiresAt") || null,
      pinned: form.get("pinned") === "on",
    });
    if (result) setShareUrl(location.origin + result.url);
  }
  return (
    <div className="flask-editor editor-shell">
      <header className="editor-topbar">
        <EditorBreadcrumbs project={data.project} siblings={data.siblings || []}
          scenes={scenes} scene={scene} onScene={selectScene} />
        <div className="editor-top-actions">
          <span className="editor-save-status" role="status">
            {viewingHistory ? "Viewing saved version" : data.busy
              ? "● CleanTake is working"
              : data.run?.status === "awaiting_input"
                ? "CleanTake has a question"
                : "● Saved"}{" "}
          </span>
          <button className="editor-share-button" disabled={data.busy || viewingHistory} onClick={() => setSharing(true)}>
            Share
          </button>
          <button
            className="editor-export-button"
            disabled={data.busy || viewingHistory}
            onClick={() => void store.act("export")}
          >
            <Download size={14} /> Export
          </button>
          {data.export && (
            <>
              <a href={"/api/editor/projects/" + data.project.id + "/download"}>
                Download
              </a>
              <button
                disabled={data.busy}
                onClick={() => void store.act("clipboard")}
              >
                Copy video
              </button>
            </>
          )}
        </div>
      </header>
      {data.busy && (
        <div className="editor-busy">
          <span>
            CleanTake is changing this project. Watch the preview or send a
            message below.
          </span>
          <button onClick={() => void store.act("cancel")}>Cancel work</button>
        </div>
      )}
      {(store.error || preview.error) && (
        <div className="editor-error" role="alert">
          {store.error ||
            "Showing the last valid preview. " + preview.error}
        </div>
      )}
      <div className={"editor-workspace " + (panel ? "" : "panel-collapsed")}>
        <nav className="editor-panel-rail" aria-label="Editor panels">
          {([
            ["chat", "CleanTake", Sparkles],
            ["history", "Version history", History],
            ["feedback", `Feedback (${unresolved.length})`, MessageSquareMore],
            ["annotations", "Annotations", NotebookPen],
          ] as const).map(([id, label, Icon]) => (
              <button key={id} className={panel === id ? "active" : ""}
                aria-label={label} title={label} aria-pressed={panel === id}
                onClick={() => openPanel(panel === id ? null : id)}>
                <Icon size={20} strokeWidth={1.6} />
                {id === "feedback" && unresolved.length > 0 && <span className="editor-rail-badge">{unresolved.length}</span>}
              </button>
          ))}
          <button className={`editor-rail-annotate ${drawing ? "active" : ""}`}
            aria-label="Annotate" title="Annotate" aria-pressed={drawing}
            aria-expanded={drawing} aria-controls="editor-annotation-tools" disabled={data.busy}
            onClick={() => {
              setDrawing(!drawing);
              if (!drawing) store.command("pause");
            }}>
            <Pencil size={20} strokeWidth={1.6} />
            {strokes.length > 0 && <span className="editor-rail-badge">{strokes.length}</span>}
          </button>
          <button className="editor-panel-collapse" aria-label={panel ? "Collapse sidebar" : "Expand sidebar"}
            title={panel ? "Collapse sidebar" : "Expand sidebar"} onClick={() => openPanel(panel ? null : "chat")}>
            {panel ? <PanelRightClose size={19} /> : <PanelRightOpen size={19} />}
          </button>
        </nav>
        <main className="editor-center">
          <div
            className="editor-stage"
            onPointerDown={(e) => {
              if (!drawing && zoom > 1) {
                panAnchor.current = {
                  x: e.clientX - pan.x,
                  y: e.clientY - pan.y,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }
            }}
            onPointerMove={(e) => {
              if (panAnchor.current)
                setPan({
                  x: e.clientX - panAnchor.current.x,
                  y: e.clientY - panAnchor.current.y,
                });
            }}
            onPointerUp={() => (panAnchor.current = null)}
            onPointerCancel={() => (panAnchor.current = null)}
          >
            {viewingHistory && <div className="editor-viewing-version">Saved version<button onClick={() => void store.viewCheckpoint(null)}>Back to current</button></div>}
            <AnnotatedPreview
              drawing={drawing} disabled={data.busy} strokes={strokes} onChange={changeStrokes}
              onDrawingChange={(next) => {
                setDrawing(next);
                if (next) store.command("pause");
              }}
              style={{
                "--editor-aspect": (preview.width || 1920) / (preview.height || 1080),
                aspectRatio: `${preview.width || 1920}/${preview.height || 1080}`,
                transform: `translate(${pan.x}px,${pan.y}px) scale(${zoom})`,
              } as React.CSSProperties}
            >
              <iframe
                ref={frame}
                title="Live video preview"
                allow="autoplay; fullscreen"
                src={`/api/editor/projects/${data.project.id}/preview?${store.viewedCheckpoint ? "checkpoint=" + store.viewedCheckpoint : "v=" + preview.revision}`}
                onLoad={() => store.command("seek", { time: store.time })}
              />
            </AnnotatedPreview>

          </div>
          {compare && (
            <div className="editor-comparison">
              <header>
                Before · saved version
                <button onClick={() => setCompare("")}>Close comparison</button>
              </header>
              <iframe
                title="Before version"
                src={
                  "/api/editor/projects/" +
                  data.project.id +
                  "/preview?checkpoint=" +
                  compare
                }
              />
            </div>
          )}
          <PlaybackToolbar time={store.time} duration={duration} playing={store.playing}
            zoom={zoom} timelineZoom={timelineZoom} timelineSeconds={timelineSeconds} playbackRate={store.playbackRate}
            onSeek={(time) => store.seek(time)} onPlay={() => store.togglePlayback()}
            onPlaybackRate={(rate) => store.setPlaybackRate(rate)}
            onZoom={(value) => { setZoom(value); setPan({ x: 0, y: 0 }); }}
            onTimelineZoom={setTimelineZoom} />
        </main>
        <div className={`editor-feedback-overlay ${panel === "annotations" ? "docked" : ""}`}>
          <FeedbackComposer docked={panel === "annotations"} onDockChange={(next) => openPanel(next ? "annotations" : null)} store={store} strokes={strokes} replyTo={feedbackReplyTo}
            onSubmitted={() => { changeStrokes([]); setFeedbackReplyTo(null); setDrawing(false); openPanel("feedback"); }} />
        </div>
        <Timeline
          projectId={data.project.id}
          preview={preview}
          checkpointId={store.viewedCheckpoint}
          time={store.time}
          visibleSeconds={timelineSeconds}
          selectedId={store.selection?.id}
          sceneId={scene?.id}
          rangeEnd={rangeEnd ? Number(rangeEnd) : undefined}
          busy={data.busy || viewingHistory}
          onSeek={(time) => store.seek(time)}
          onRange={(start, end) => {
            store.seek(start);
            setRangeEnd(end.toFixed(2));
          }}
          onScene={selectScene}
          onElement={selectElement}
          onEdit={async (element, change) => {
            const result = await store.act("timeline", { id: element.id, revision: preview.revision, ...change });
            if (result) store.select({ ...element, ...change });
          }}
        />
        <div className="editor-version-panel" hidden={panel !== "history"}>
          <VersionHistory projectId={data.project.id} versions={data.checkpoints} messages={data.messages}
            currentId={data.current?.id} selectedId={store.viewedCheckpoint} busy={data.busy}
            onSelect={(id) => { void store.viewCheckpoint(id); changeStrokes([]); }}
            onCompare={setCompare}
            onRestore={async (id) => { if (await store.act("restore", { id })) await store.viewCheckpoint(null); }} />
        </div>
        <aside className="editor-right" hidden={panel !== "chat" && panel !== "feedback"}>
          <div className="editor-panel-title">
            <strong>
              {edit ? "CleanTake" : "Feedback"}
            </strong>
            <p>
              {data.busy
                ? "Changes appear live. Project controls are locked."
                : edit
                  ? "Select something, then describe the result."
                  : "Point, draw, or record a comment."}
            </p>
          </div>
          <div
            className="editor-messages"
            ref={(node) => {
              if (node && edit) node.scrollTop = node.scrollHeight;
            }}
          >
            {visible.length ? (
              visible.map((entry) => (
                <div className={"editor-message " + entry.role} key={entry.id}>
                  <header>
                    {entry.author ||
                      (entry.role === "assistant"
                        ? "✦ CleanTake"
                        : entry.role === "comment"
                          ? "You"
                          : "You")}
                    <time>
                      {new Date(entry.at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  </header>
                  {entry.selection && (
                    <button
                      className="context-chip"
                      onClick={() => {
                        if (
                          entry.revision &&
                          entry.revision !== preview.revision
                        ) {
                          const previous = data.checkpoints.find((c) =>
                            c.signature?.startsWith(entry.revision!),
                          );
                          if (previous) {
                            setCompare(previous.id);
                            store.setError(
                              "This comment belongs to the earlier version shown for comparison.",
                            );
                            store.emit();
                          }
                        } else if (entry.selection)
                          store.select(entry.selection);
                        changeStrokes(entry.strokes || []);
                      }}
                    >
                      {entry.selection.name} ·{" "}
                      {stamp(entry.selection.time || 0)}
                      {entry.selection.end !== undefined
                        ? "–" + stamp(entry.selection.end)
                        : ""}
                    </button>
                  )}
                  {entry.role === "comment" ? <Markdown text={entry.text || ""} /> : <p>{entry.text}</p>}
                  {entry.tags && entry.tags.length > 0 && <div className="editor-feedback-tags">{entry.tags.map((id) => {
                    const label = defaultLabels.find((item) => item.id === id);
                    return label ? <span key={id} style={{ color: label.color }}>{label.name}</span> : null;
                  })}</div>}
                  {entry.visuals?.map((visual) => <video key={visual.file.key} className="editor-feedback-video" controls src={visual.file.url} />)}
                  {entry.attachments?.map((file) => <a key={file.key} href={file.url} target="_blank" rel="noreferrer">{file.name}</a>)}
                  {entry.references && entry.references.length > 0 && <div className="editor-message-references">{entry.references.map((reference) => <span key={`${reference.kind}:${reference.id}`} title={`${referenceNames[reference.kind]}: ${reference.label}`}>{reference.label}</span>)}</div>}
                  {entry.options?.map((option) => (
                    <button
                      key={option.id}
                      disabled={data.busy}
                      onClick={() => {
                        openPanel("chat");
                        setPrompt(
                          `Use the curated component ${option.id}: ${option.label}.`,
                        );
                      }}
                    >
                      {option.label}
                    </button>
                  ))}
                  {entry.role === "comment" &&
                    data.messages.some((m) => m.feedbackId === entry.id) && (
                      <button onClick={() => openPanel("chat")}>
                        View requested edit →
                      </button>
                    )}
                  {entry.recording && (
                    <audio
                      controls
                      src={
                        "/api/editor/projects/" +
                        data.project.id +
                        "/recordings/" +
                        entry.recording
                      }
                    />
                  )}{" "}
                  {entry.role === "comment" && (
                    <div className="editor-comment-actions">
                      <button
                        disabled={data.busy}
                        onClick={() => {
                          openPanel("chat");
                          store.setSelection(entry.selection || null);
                          store.emit();
                          setPrompt(entry.text || "");
                          setReplyTo(entry.id);
                          changeStrokes(entry.strokes || []);
                        }}
                      >
                        ✦ Try a fix
                      </button>
                      <button
                        disabled={data.busy}
                        onClick={() => {
                          setFeedbackReplyTo(entry.id);
                        }}
                      >
                        Reply
                      </button>
                      <button
                        disabled={data.busy}
                        onClick={() =>
                          void store.act("resolve", { id: entry.id })
                        }
                      >
                        Done
                      </button>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="editor-empty">
                {edit
                  ? "Ready when you are. Ask for a title change, a tighter cut, or a quieter soundtrack."
                  : "No comments yet. Select a moment and add the first one."}
              </div>
            )}
          </div>
          {edit && <form
            className="editor-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {store.selection && (
              <div className="context-chip">
                {store.selection.name} · {stamp(store.time)}
                <button
                  type="button"
                  onClick={() => {
                    store.setSelection(null);
                    store.emit();
                  }}
                >
                  ×
                </button>
              </div>
            )}
            {strokes.length > 0 && <small className="editor-drawing-attached">{strokes.length} {strokes.length === 1 ? "drawing" : "drawings"} attached</small>}
            {replyTo && (
              <small>
                Replying to feedback{" "}
                <button type="button" onClick={() => setReplyTo(null)}>
                  ×
                </button>
              </small>
            )}
            <ChatInput value={prompt} references={usedReferences} choices={choices}
              onChange={setPrompt} onReferencesChange={setReferences} onSubmit={() => void submit()}
              disabled={viewingHistory || uploading}
              placeholder={viewingHistory ? "Return to the current version to edit…" : data.busy ? "Steer CleanTake… @ to add context" : "Describe an edit… @ context · / commands"} />
            {rangeEnd && <div className="context-chip"><Clock3 size={12} />{stamp(store.time)}–{stamp(Number(rangeEnd))}<button type="button" aria-label="Clear selected range" onClick={() => setRangeEnd("")}>×</button></div>}
            <div className="editor-compose-actions">
              <button type="button" className="editor-attach-assets" aria-label="Attach assets" title="Attach assets" disabled={data.busy || viewingHistory || uploading} onClick={() => upload.current?.click()}><Paperclip size={16} /></button>
              <input ref={upload} type="file" multiple hidden aria-label="Upload chat assets" onChange={async (event) => {
                const files = Array.from(event.target.files || []);
                event.target.value = "";
                setUploading(true);
                try {
                  for (const file of files) {
                    const saved = await store.upload(file);
                    const reference = assetReference({ path: saved.path, name: file.name });
                    setReferences((current) => [...current, reference]);
                    setPrompt((current) => `${current.trimEnd()} ${reference.token} `.trimStart());
                  }
                } catch (error) { store.setError(String(error)); }
                finally { setUploading(false); }
              }} />
              <button
                type="button"
                disabled={data.busy}
                onClick={() => void record()}
              >
                {recorder ? <Square size={14} /> : <Mic size={16} />}
                {recorder ? "Stop recording" : recording ? "Voice attached" : "Voice note"}
              </button>
              <button
                className="primary editor-send-button"
                aria-label={edit ? data.busy ? "Send direction" : "Send to CleanTake" : "Add comment"}
                title={edit ? data.busy ? "Send direction" : "Send to CleanTake" : "Add comment"}
                disabled={uploading || viewingHistory || (!prompt.trim() && !recording) || (data.busy && !edit)}
              ><ArrowUp size={18} /></button>
            </div>
          </form>}
        </aside>
      </div>
      {sharing && (
        <div className="editor-modal-backdrop">
          <section className="editor-modal">
            <header>
              <h2>Share video</h2>
              <button className="editor-icon-button" aria-label="Close sharing" onClick={() => setSharing(false)}><X size={16} /></button>
            </header>
            <p>Shares the completed cut, never unfinished agent work.</p>
            <form onSubmit={createShare}>
              <label>
                Access
                <select name="access">
                  <option value="comment">Can comment</option>
                  <option value="view">Can view</option>
                </select>
              </label>
              <label>
                <input type="checkbox" name="pinned" /> Pin this version
              </label>
              <details>
                <summary>Advanced settings</summary>
                <label>
                  Passphrase
                  <input name="password" type="password" />
                </label>
                <label>
                  Expires
                  <input name="expiresAt" type="datetime-local" />
                </label>
              </details>
              <button className="primary" disabled={data.busy}>
                Create review link
              </button>
            </form>
            {shareUrl && (
              <input
                aria-label="Review link"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
              />
            )}
          </section>
        </div>
      )}
    </div>
  );
}
