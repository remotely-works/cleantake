"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import { ArrowUp, Clock3, Copy, Download, FileVideo, Paperclip, History, MessageSquareMore, NotebookPen, Captions, LockKeyhole, ShieldCheck, Share2, Sparkles, Mic, PanelRightClose, PanelRightOpen, Pencil, Redo2, Square, X } from "lucide-react";
import { Menu, MenuItem } from "../product/ui";
import { AgentActivity } from "./AgentActivity";
import { ComparisonPlayer } from "./ComparisonPlayer";
import { WorkflowsDialog } from "./WorkflowsDialog";
import { SubtitlesPanel } from "./SubtitlesPanel";
import { InlineEdit } from "./InlineEdit";
import { BriefPanel } from "./BriefPanel";
import { ChatInput } from "./ChatInput";
import { ChatMessages, type ChatScroll } from "./ChatMessages";
import { AppNavigation } from "../AppNavigation";
import { referenceChoices, assetReference, referenceNames } from "./chat-references";
import { EditorStore } from "./store";
import { PlaybackToolbar } from "./PlaybackToolbar";
import { VersionReview } from "./VersionReview";
import { VersionHistory } from "./VersionHistory";
import { Timeline } from "./Timeline";
import { EditorBreadcrumbs } from "./EditorBreadcrumbs";
import { FeedbackComposer } from "./FeedbackComposer";
import { Markdown } from "../product/markdown";
import defaultLabels from "@/lib/product/default-labels.json";
import { AnnotatedPreview } from "./AnnotatedPreview";
import type { EditorState, ElementInfo, Stroke, ChatReference, Entry } from "./types";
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
  const [panel, setPanel] = useState<"chat" | "history" | "feedback" | "annotations" | "brief" | "subtitles" | null>("chat");
  const [choiceEditor, setChoiceEditor] = useState<{ id: string; nonce: number } | null>(null);
  const [chatMode, setChatMode] = useState<"edit" | "ask">(initial.chatHistory?.redo?.request.mode || "edit");
  const [workflowsOpen, setWorkflowsOpen] = useState(false);
  const [prompt, setPrompt] = useState(initial.chatHistory?.redo?.request.text || "");
  const [sharing, setSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [references, setReferences] = useState<ChatReference[]>(initial.chatHistory?.redo?.request.references || []);
  const [uploading, setUploading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const range = store.selectionRange;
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
  const chatInput = useRef<HTMLTextAreaElement>(null);
  const chatScroll = useRef<ChatScroll | null>(null);
  const choices = referenceChoices({ ...data, preview });
  const usedReferences = references.filter((reference) => prompt.includes(reference.token));
  const snapshot = store.viewSnapshot?.revision === preview.revision ? store.viewSnapshot : null;
  const contextScene = snapshot && preview.scenes?.find((item) => snapshot.time >= item.start && snapshot.time < item.start + item.duration);
  const visibleReferences = [
    ...(contextScene ? [`scene:${contextScene.id}`] : []),
    ...(snapshot?.elements.map((item) => `layer:${item.id}`) || []),
  ];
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
  const saveStatus = viewingHistory ? "Viewing saved version" : data.busy ? "Clippy is working" : data.run?.status === "awaiting_input" ? "Clippy has a question" : "Saved";
  function openPanel(next: typeof panel) {
    setPanel(next);
    if (next === "history" && data.checkpoints[0]) void store.loadVersionDiff(data.checkpoints[0].id);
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
  const undoableRuns = new Map(data.messages.filter((entry) => entry.runId && data.chatHistory?.undoableTurns.includes(entry.id)).map((entry) => [entry.runId!, entry.id]));
  async function submit(text = prompt, inline = false, controlReferences?: ChatReference[]): Promise<boolean> {
    const agent = edit || controlReferences !== undefined;
    if ((agent && viewingHistory) || preparing || (!text.trim() && !recording)) return false;
    const actionText = text.trim().replace(/^@clippy\b\s*/i, "");
    if (!inline && actionText === "/workflows") { setPrompt(""); setWorkflowsOpen(true); return true; }
    if (!inline && /^\/compare(?:\s|$)/.test(actionText)) {
      const result = await store.act("compare", { text, references: usedReferences });
      if (result) { setPrompt(""); setReferences([]); chatScroll.current?.followLatest(); }
      return Boolean(result);
    }
    const selected = controlReferences !== undefined ? null : store.selection;
    const selectedRange = controlReferences !== undefined ? null : store.selectionRange;
    setPreparing(true);
    try {
      const snapshot = await store.readViewContext();
      const visibleScene = snapshot && preview.scenes?.find((item) => snapshot.time >= item.start && snapshot.time < item.start + item.duration);
      const selection = {
        ...selected,
        name: selected?.name || (selectedRange ? "Selected range" : "Whole video"),
        time: selectedRange?.start ?? snapshot?.time ?? store.time,
        ...(selectedRange ? { end: selectedRange.end } : {}),
      };
      const viewContext = snapshot && {
        ...snapshot,
        sceneId: visibleScene?.id,
      };
      const targetReference = inline && selected ? choices.find((choice) => choice.kind === "layer" && choice.id === selected.id || choice.kind === "scene" && `scene:${choice.id}` === selected.id) : null;
      const body = { text: text.trim(), mode: inline || controlReferences !== undefined ? "edit" : chatMode, selection, strokes: inline || controlReferences !== undefined ? [] : strokes, recording: inline || controlReferences !== undefined ? null : recording, replyTo: inline || controlReferences !== undefined ? null : replyTo, viewContext,
        references: controlReferences ?? (inline ? targetReference ? [targetReference] : [] : usedReferences),
      };
      chatScroll.current?.followLatest();
      const result = await store.act(agent ? (data.busy ? "steer" : "run") : "comments", body);
      if (result) {
        if (!inline && controlReferences === undefined) { setPrompt(""); setReferences([]); changeStrokes([]); setRecording(null); setReplyTo(null); }
        else { store.closeInline(); openPanel("chat"); }
        store.clearRange();
      }
      return Boolean(result);
    } catch (error) { store.setError(String(error)); return false; }
    finally { setPreparing(false); }
  }
  async function subtitleCommand(text: string) {
    openPanel("chat");
    setChatMode("edit");
    const ids = new Set(preview.subtitles?.map((track) => track.id));
    return submit(text, false, choices.filter((choice) => choice.kind === "layer" && ids.has(choice.id)));
  }
  async function changeTurn(action: "chat-undo" | "chat-redo", id?: string) {
    if (preparing || data.busy) return;
    setPreparing(true);
    try {
      const result: { request: Entry } | null = await store.act(action, { id });
      if (!result) return;
      await store.viewCheckpoint(null);
      openPanel("chat");
      if (action === "chat-undo") {
        const request = result.request;
        setPrompt(request.text || "");
        setReferences(request.references || []);
        setChatMode(request.mode || "edit");
        changeStrokes(request.selection?.strokes || request.strokes || []);
        setRecording(request.selection?.recording || request.recording || null);
        setReplyTo(request.feedbackId || null);
        store.restoreRequest(request.selection || null);
      } else if (prompt === result.request.text) { setPrompt(""); setReferences([]); changeStrokes([]); setRecording(null); setReplyTo(null); store.closeInline(); }
      chatScroll.current?.followLatest();
      requestAnimationFrame(() => { chatInput.current?.focus(); chatInput.current?.setSelectionRange(0, chatInput.current.value.length); });
    } finally { setPreparing(false); }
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
    store.select(el, !viewingHistory && edit);
  }
  function selectScene(item: NonNullable<EditorState["preview"]["scenes"]>[number], inline = false) {
    store.select({
      id: "scene:" + item.id,
      kind: "scene",
      duration: item.duration,
      name: item.name,
      sceneId: item.id,
      start: item.start,
      selector: '[data-composition-id="' + item.id + '"]',
    }, inline);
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
      <AppNavigation project={data.project} actions={<>
          <button aria-label="Share" title="Share" disabled={data.busy || viewingHistory} onClick={() => setSharing(true)}>
            <Share2 size={20} strokeWidth={1.6} />
          </button>
          <button
            aria-label="Export" title="Export video"
            disabled={data.busy || viewingHistory}
            onClick={() => void store.act("export")}
          >
            <FileVideo size={21} strokeWidth={1.6} />
          </button>
          {data.export && (
            <>
              <a aria-label="Download" title="Download video" href={"/api/editor/projects/" + data.project.id + "/download"}>
                <Download size={20} strokeWidth={1.6} />
              </a>
              <button
                disabled={data.busy}
                aria-label="Copy video" title="Copy video"
                onClick={() => void store.act("clipboard")}
              >
                <Copy size={20} strokeWidth={1.6} />
              </button>
            </>
          )}
          <span className={`editor-save-status ${data.busy ? "working" : ""}`} role="status" aria-label={saveStatus} title={saveStatus}><span aria-hidden="true" /><span className="editor-visually-hidden">{saveStatus}</span></span>
        </>}>
        <EditorBreadcrumbs project={data.project} siblings={data.siblings || []} />
      </AppNavigation>
      <div className="editor-content">
      {data.busy && (
        <div className="editor-busy">
          <span>
            Clippy is changing this project. Watch the preview or send a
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
            ["chat", "Clippy", Sparkles],
            ["history", "Version history", History],
            ["feedback", `Feedback (${unresolved.length})`, MessageSquareMore],
            ["annotations", "Annotations", NotebookPen],
            ["brief", "Brief & choices", ShieldCheck],
            ["subtitles", "Subtitles", Captions],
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
            {viewingHistory && !store.review && <div className="editor-viewing-version">Saved version<button onClick={() => void store.viewCheckpoint(null)}>Back to current</button></div>}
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
                src={`/api/editor/projects/${data.project.id}/preview?${store.viewedCheckpoint ? "checkpoint=" + store.viewedCheckpoint : "v=" + preview.revision}&bridge=4`}
                onLoad={() => store.command("seek", { time: store.time })}
              />
            </AnnotatedPreview>
            {store.inlineEditing && edit && !viewingHistory && !drawing && <InlineEdit key={store.selection?.id || "range"}
              selection={store.selection} sceneName={preview.scenes?.find((item) => item.id === store.selection?.sceneId)?.name} range={range} frame={store.iframe}
              disabled={data.busy || preparing} onSubmit={(text) => submit(text, true)} onClose={() => store.closeInline()} />}
          </div>
          {store.review && <VersionReview diff={store.review.diff} change={store.reviewChange} side={store.review.side}
            beforeNumber={data.checkpoints.length - data.checkpoints.findIndex((item) => item.id === store.review!.diff.beforeId)}
            afterNumber={data.checkpoints.length - data.checkpoints.findIndex((item) => item.id === store.review!.diff.afterId)}
            onSide={(side) => void store.setReviewSide(side)} onClose={() => void store.viewCheckpoint(null)} />}
          <PlaybackToolbar time={store.time} duration={duration} playing={store.playing}
            zoom={zoom} timelineZoom={timelineZoom} timelineSeconds={timelineSeconds} playbackRate={store.playbackRate}
            onSeek={(time) => store.seek(time)} onPlay={() => store.togglePlayback()}
            onPlaybackRate={(rate) => store.setPlaybackRate(rate)}
            onZoom={(value) => { setZoom(value); setPan({ x: 0, y: 0 }); }}
            onTimelineZoom={setTimelineZoom} />
        </main>
        <div className={`editor-feedback-overlay ${panel === "annotations" ? "docked" : ""}`} hidden={Boolean(store.review || store.inlineEditing && edit && !drawing)}>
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
          changes={store.review?.diff.changes.flatMap((change) => {
            const target = change[store.review!.side];
            return target ? [{ id: target.id, kind: target.kind, status: change.status, active: change.id === store.review!.changeId }] : [];
          })}
          sceneId={scene?.id}
          hoveredId={store.hoveredId}
          rangeStart={range?.start}
          rangeEnd={range?.end}
          busy={data.busy || viewingHistory}
          onSeek={(time) => store.seek(time)}
          onRange={(start, end) => store.setRange(start, end)}
          onClearRange={() => store.clearRange()}
          onScene={(item) => selectScene(item, !viewingHistory && edit)}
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
            diffs={store.versionDiffs} loading={store.diffRequests}
            review={store.review ? { versionId: store.review.diff.afterId, changeId: store.review.changeId } : undefined}
            onLoadChanges={(id) => void store.loadVersionDiff(id)}
            onCompare={(id, changeId) => { changeStrokes([]); void store.reviewVersion(id, changeId); }}
            onChatCompare={async (id) => { if (await store.act("compare", { ids: [id, data.current?.id] })) openPanel("chat"); }}
            onRestore={async (id) => { if (await store.act("restore", { id })) await store.viewCheckpoint(null); }} />
        </div>
        <div className="editor-version-panel" hidden={panel !== "brief"}>
          <BriefPanel key={`${choiceEditor?.id || "overview"}:${choiceEditor?.nonce || 0}`} brief={data.brief || { revision: null, text: "", choices: [] }} preview={data.preview} disabled={data.busy || viewingHistory} initialChoiceId={choiceEditor?.id}
            onSave={async (input) => Boolean(await store.act("brief", input))} />
        </div>
        <div className="editor-version-panel" hidden={panel !== "subtitles"}>
          <SubtitlesPanel preview={preview} disabled={data.busy || viewingHistory}
            onCommand={subtitleCommand} />
        </div>
        <aside className="editor-right" hidden={panel !== "chat" && panel !== "feedback"}>
          <div className="editor-panel-title">
            <strong>
              {edit ? "Clippy" : "Feedback"}
            </strong>
            <p>
              {data.busy
                ? "Changes appear live. Project controls are locked."
                : edit
                  ? "Select something, then describe the result."
                  : "Point, draw, or record a comment."}
            </p>
          </div>
          <ChatMessages controller={chatScroll} enabled={edit}>
            {visible.length ? (
              visible.map((entry) => (
                <div className={"editor-message " + entry.role} key={entry.id}>
                  <header>
                    {entry.author ||
                      (entry.role === "assistant"
                        ? "✦ Clippy"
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
                            void store.viewCheckpoint(previous.id, { time: entry.selection?.time || 0 });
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
                  {entry.role === "comment" ? <Markdown text={entry.text || ""} /> : entry.text ? <p>{entry.text}</p> : null}
                  {entry.comparison && <ComparisonPlayer projectId={data.project.id} versions={entry.comparison} />}
                  {entry.role === "user" && entry.runId && !visible.slice(visible.indexOf(entry) + 1).some((later) => later.role === "user" && later.runId === entry.runId) && <AgentActivity entries={data.messages} runId={entry.runId} versions={data.checkpoints} busy={data.busy && data.run?.id === entry.runId} undoDisabled={data.busy || preparing || viewingHistory} onUndo={undoableRuns.has(entry.runId) ? () => void changeTurn("chat-undo", undoableRuns.get(entry.runId!)) : undefined} onReview={(id) => { openPanel("history"); void store.loadVersionDiff(id); }} />}
                  {entry.tags && entry.tags.length > 0 && <div className="editor-feedback-tags">{entry.tags.map((id) => {
                    const label = defaultLabels.find((item) => item.id === id);
                    return label ? <span key={id} style={{ color: label.color }}>{label.name}</span> : null;
                  })}</div>}
                  {entry.visuals?.map((visual) => <video key={visual.file.key} className="editor-feedback-video" controls src={visual.file.url} />)}
                  {entry.attachments?.map((file) => <a key={file.key} href={file.url} target="_blank" rel="noreferrer">{file.name}</a>)}
                  {entry.references && entry.references.length > 0 && <div className="editor-message-references">{entry.references.map((reference) => <button type="button" key={`${reference.kind}:${reference.id}`} title={`${referenceNames[reference.kind]}: ${reference.label}`} onClick={() => { const quote = data.transcripts?.find((item) => item.id === reference.id); if (reference.kind === "transcript" && quote?.start !== null && quote?.start !== undefined) { store.command("pause"); store.seek(quote.start); } }}>{reference.kind === "transcript" ? "“" + reference.label + "”" : reference.label}</button>)}</div>}
                  {entry.conflicts && <div className="editor-choice-conflicts">
                    {entry.conflicts.map((conflict) => <div key={conflict.choiceId}>
                      <strong><LockKeyhole size={12} />{conflict.text}</strong><p>{conflict.reason}</p>
                      <button disabled={data.busy} onClick={() => { setChoiceEditor((current) => ({ id: conflict.choiceId, nonce: (current?.nonce || 0) + 1 })); openPanel("brief"); }}><Pencil size={12} /> Edit choice</button>
                    </div>)}
                    {entry.retryText && <button disabled={data.busy} onClick={() => { openPanel("chat"); setPrompt(entry.retryText!); }}>Retry request</button>}
                  </div>}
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
          </ChatMessages>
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
            <ChatInput inputRef={chatInput} onReference={(reference) => { const quote = data.transcripts?.find((item) => item.id === reference.id); if (reference.kind === "transcript" && quote?.start !== null && quote?.start !== undefined) { store.command("pause"); store.seek(quote.start); } }} workflows={data.workflows} onManageWorkflows={() => setWorkflowsOpen(true)} value={prompt} references={usedReferences} choices={choices} visibleReferences={visibleReferences}
              onChange={setPrompt} onReferencesChange={setReferences} onSubmit={() => void submit()}
              disabled={viewingHistory || uploading || preparing}
              placeholder={viewingHistory ? "Return to the current version to edit…" : data.busy ? "Steer Clippy… @ context · / actions" : chatMode === "ask" ? "Ask about the video… @ context · / actions" : "Describe an edit… @ context · / actions"} />
            {range && <div className="context-chip"><Clock3 size={12} />{stamp(range.start)}–{stamp(range.end)}<button type="button" aria-label="Clear selected range" onClick={() => store.clearRange()}>×</button></div>}
            <div className="editor-compose-actions">
              <Menu label={chatMode === "edit" ? "Edit" : "Ask"} title="Chat mode" className="editor-chat-mode">
                <MenuItem disabled={data.busy} onClick={() => setChatMode("edit")}>Edit</MenuItem>
                <MenuItem disabled={data.busy} onClick={() => setChatMode("ask")}>Ask</MenuItem>
              </Menu>
              {data.chatHistory?.redo && <button type="button" className="editor-turn-redo" aria-label="Redo turn" title="Restore the undone turns" disabled={data.busy || preparing || viewingHistory} onClick={() => void changeTurn("chat-redo")}><Redo2 size={14} />Redo</button>}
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
                aria-label={edit ? data.busy ? "Send direction" : "Send to Clippy" : "Add comment"}
                title={edit ? data.busy ? "Send direction" : "Send to Clippy" : "Add comment"}
                disabled={preparing || uploading || viewingHistory || (!prompt.trim() && !recording) || (data.busy && !edit)}
              ><ArrowUp size={18} /></button>
            </div>
          </form>}
        </aside>
      </div>
      </div>
      {workflowsOpen && <WorkflowsDialog value={data.workflows || { revision: null, items: [] }} onClose={() => setWorkflowsOpen(false)} onSave={async (value) => Boolean(await store.act("workflows", value))} />}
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
