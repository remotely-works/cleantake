"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import { ArrowUp, Clock3, Download, FolderOpen, History, MessageSquareMore, Sparkles, Mic, PanelRightClose, PanelRightOpen, Pencil, Pause, Play, Square, StepBack, StepForward, X } from "lucide-react";
import { EditorStore } from "./store";
import { Timeline } from "./Timeline";
import { EditorBreadcrumbs } from "./EditorBreadcrumbs";
import { AnnotatedPreview } from "./AnnotatedPreview";
import type { EditorState, ElementInfo, Stroke } from "./types";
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
  const [panel, setPanel] = useState<"assets" | "chat" | "feedback" | null>("chat");
  const [prompt, setPrompt] = useState("");
  const [history, setHistory] = useState(false);
  const [compare, setCompare] = useState("");
  const [sharing, setSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [assetFilter, setAssetFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");
  const [drawing, setDrawing] = useState(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
  const [recording, setRecording] = useState<string | null>(null);
  const panAnchor = useRef<{ x: number; y: number } | null>(null);
  const recordingChunks = useRef<Blob[]>([]);
  const upload = useRef<HTMLInputElement>(null);
  const scenes = data.preview.scenes || [];
  const scene =
    scenes.find(
      (s) => store.time >= s.start && store.time < s.start + s.duration,
    ) ||
    scenes[0];
  const duration = data.preview.duration || 30;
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
    };
    const result = await store.act(
      edit ? (data.busy ? "steer" : "run") : "comments",
      body,
    );
    if (result) {
      setPrompt("");
      setStrokes([]);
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
            {data.busy
              ? "● CleanTake is working"
              : data.run?.status === "awaiting_input"
                ? "CleanTake has a question"
                : "● Saved"}{" "}
          </span>
          <button className="editor-icon-button" aria-label="Version history" title="Version history" onClick={() => setHistory(!history)}><History size={17} /></button>
          <button className="editor-share-button" disabled={data.busy} onClick={() => setSharing(true)}>
            Share
          </button>
          <button
            className="editor-export-button"
            disabled={data.busy}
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
      {(store.error || data.preview.error) && (
        <div className="editor-error" role="alert">
          {store.error ||
            "Showing the last valid preview. " + data.preview.error}
        </div>
      )}
      <div className={"editor-workspace " + (panel ? "" : "panel-collapsed")}>
        <nav className="editor-panel-rail" aria-label="Editor panels">
          {([
            ["assets", "Assets", FolderOpen],
            ["chat", "CleanTake", Sparkles],
            ["feedback", `Feedback (${unresolved.length})`, MessageSquareMore],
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
        <aside className="editor-left" hidden={panel !== "assets"}>
          <div className="editor-panel-title"><strong>Assets</strong>
            <p>Media for your project</p>
          </div>
            <div className="editor-assets">
              <input
                placeholder="Find an asset…"
                aria-label="Find an asset"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <div className="asset-filters">
                {["all", "video", "image", "audio"].map((filter) => (
                  <button
                    className={filter === assetFilter ? "active" : ""}
                    key={filter}
                    onClick={() => setAssetFilter(filter)}
                  >
                    {filter}
                  </button>
                ))}
              </div>
              <button
                disabled={data.busy}
                onClick={() => upload.current?.click()}
              >
                ＋ Upload asset
              </button>
              <input
                hidden
                type="file"
                ref={upload}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file)
                    try {
                      await store.upload(file);
                    } catch (error) {
                      store.setError(String(error));
                      store.emit();
                    }
                }}
              />
              {data.assets
                .filter(
                  (a) =>
                    (assetFilter === "all" || a.type === assetFilter) &&
                    a.name.toLowerCase().includes(query.toLowerCase()),
                )
                .map((asset) => (
                  <button
                    className="editor-asset"
                    key={asset.path}
                    onClick={() =>
                      store.select({ name: asset.name, id: asset.path })
                    }
                  >
                    {asset.type === "image" ? (
                      <img
                        alt=""
                        src={
                          "/api/editor/projects/" +
                          data.project.id +
                          "/files/" +
                          asset.path
                        }
                      />
                    ) : (
                      <span>{asset.type === "audio" ? "♫" : "▸"}</span>
                    )}
                    <div>
                      {asset.name}
                      <small>{asset.type}</small>
                    </div>
                  </button>
                ))}
            </div>
        </aside>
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
            <AnnotatedPreview
              drawing={drawing} disabled={data.busy} strokes={strokes} onChange={setStrokes}
              onDrawingChange={(next) => {
                setDrawing(next);
                if (next) store.command("pause");
              }}
              style={{
                "--editor-aspect": (data.preview.width || 1920) / (data.preview.height || 1080),
                aspectRatio: `${data.preview.width || 1920}/${data.preview.height || 1080}`,
                transform: `translate(${pan.x}px,${pan.y}px) scale(${zoom})`,
              } as React.CSSProperties}
            >
              <iframe
                ref={frame}
                title="Live video preview"
                allow="autoplay; fullscreen"
                src={
                  "/api/editor/projects/" +
                  data.project.id +
                  "/preview?v=" +
                  data.preview.revision
                }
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
          <div className="editor-playback">
            <button
              aria-label={store.playing ? "Pause" : "Play"}
              className="editor-play-button"
              onClick={() => store.togglePlayback()}
            >
              {store.playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
            </button>
            <span>
              {stamp(store.time)} / {stamp(duration)}
            </span>
            <input
              aria-label="Playhead"
              type="range"
              min={0}
              max={duration}
              step={0.04}
              value={Math.min(store.time, duration)}
              onChange={(e) => store.seek(Number(e.target.value))}
            />
            <button
              aria-label="Previous frame" title="Previous frame"
              onClick={() => store.seek(Math.max(0, store.time - 1 / 30))}
            >
              <StepBack size={16} />
            </button>
            <button
              aria-label="Next frame" title="Next frame"
              onClick={() =>
                store.seek(Math.min(duration, store.time + 1 / 30))
              }
            >
              <StepForward size={16} />
            </button>
              <button
                className="editor-preview-zoom" title="Preview zoom"
                onClick={() => {
                  setZoom(zoom === 1 ? 1.5 : zoom === 1.5 ? 2 : 1);
                  setPan({ x: 0, y: 0 });
                }}
              >
                {zoom === 1 ? "Fit" : Math.round(zoom * 100) + "%"}
              </button>
          </div>
        </main>
        <Timeline
          projectId={data.project.id}
          preview={data.preview}
          time={store.time}
          selectedId={store.selection?.id}
          sceneId={scene?.id}
          rangeEnd={rangeEnd ? Number(rangeEnd) : undefined}
          busy={data.busy}
          onSeek={(time) => store.seek(time)}
          onRange={(start, end) => {
            store.seek(start);
            setRangeEnd(end.toFixed(2));
          }}
          onScene={selectScene}
          onElement={selectElement}
          onEdit={async (element, change) => {
            const result = await store.act("timeline", { id: element.id, revision: data.preview.revision, ...change });
            if (result) store.select({ ...element, ...change });
          }}
        />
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
                          entry.revision !== data.preview.revision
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
                        setStrokes(entry.strokes || []);
                      }}
                    >
                      {entry.selection.name} ·{" "}
                      {stamp(entry.selection.time || 0)}
                      {entry.selection.end !== undefined
                        ? "–" + stamp(entry.selection.end)
                        : ""}
                    </button>
                  )}
                  <p>{entry.text}</p>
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
                          setStrokes(entry.strokes || []);
                        }}
                      >
                        ✦ Try a fix
                      </button>
                      <button
                        disabled={data.busy}
                        onClick={() => {
                          setReplyTo(entry.id);
                          setPrompt("");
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
          <form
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
            <textarea
              aria-label={edit ? "Message CleanTake" : "Write feedback"}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                data.busy
                  ? "Steer CleanTake while it works…"
                  : edit
                    ? "Make this title smaller…"
                    : "What could be better here?"
              }
              disabled={data.busy && !edit}
            />
            <label className="editor-range">
              <span><Clock3 size={12} /> Range ends at</span>{" "}
              <input
                type="number"
                min={store.time}
                max={duration}
                step=".1"
                aria-label="Range end"
                value={rangeEnd}
                onChange={(e) => setRangeEnd(e.target.value)}
                placeholder="seconds"
                disabled={data.busy}
              />
            </label>
            {rangeEnd && edit && (
              <button
                type="button"
                disabled={data.busy}
                onClick={() =>
                  setPrompt(
                    `Trim the selected range from ${stamp(store.time)} to ${stamp(Number(rangeEnd))}. Adjust the remaining scene timing and audio accordingly.`,
                  )
                }
              >
                Ask CleanTake to trim this range
              </button>
            )}
            <div className="editor-compose-actions">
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
                disabled={(!prompt.trim() && !recording) || (data.busy && !edit)}
              ><ArrowUp size={18} /></button>
            </div>
          </form>
        </aside>
      </div>
      {history && (
        <div className="editor-modal-backdrop">
          <section className="editor-modal">
            <header>
              <h2>Version history</h2>
              <button className="editor-icon-button" aria-label="Close version history" onClick={() => setHistory(false)}><X size={16} /></button>
            </header>
            <p>Completed edits and recovery checkpoints.</p>
            {data.checkpoints.map((cp) => (
              <div className="editor-history" key={cp.id}>
                <strong>{cp.label}</strong>
                <small>{new Date(cp.at).toLocaleString()}</small>
                <button
                  onClick={() => {
                    setCompare(cp.id);
                    setHistory(false);
                  }}
                >
                  Compare
                </button>
                <button
                  disabled={data.busy}
                  onClick={async () => {
                    await store.act("restore", { id: cp.id });
                    setHistory(false);
                  }}
                >
                  Restore
                </button>
              </div>
            ))}
          </section>
        </div>
      )}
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
