"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import { ArrowUp, ChevronDown, Clock3, FolderOpen, Paperclip, History, MessageSquareMore, Captions, LockKeyhole, ShieldCheck, Share2, Sparkles, Mic, PanelRightClose, PanelRightOpen, Pencil, Plus, Redo2, Square } from "lucide-react";
import { Menu, MenuItem } from "./ui";
import { AgentActivity } from "./AgentActivity";
import { ComparisonPlayer } from "./ComparisonPlayer";
import { WorkflowsDialog } from "./WorkflowsDialog";
import { SubtitlesPanel } from "./SubtitlesPanel";
import { AssetsPanel } from "./AssetsPanel";
import { ClippyIcon } from "./ClippyIcon";
import { BriefPanel } from "./BriefPanel";
import { GuidanceProposal } from "./GuidanceProposal";
import { ChatInput } from "./ChatInput";
import { ChatMessages, type ChatScroll } from "./ChatMessages";
import { ChatResponseActions } from "./ChatResponseActions";
import { ExportMenu } from "./ExportMenu";
import { SharePanel } from "./SharePanel";
import { AppNavigation } from "../AppNavigation";
import { NavigationHints } from "../NavigationHints";
import { referenceChoices, assetReference, referenceNames } from "./chat-references";
import { EditorStore } from "./store";
import { PlaybackToolbar } from "./PlaybackToolbar";
import { VersionReview } from "./VersionReview";
import { VersionHistory } from "./VersionHistory";
import { Timeline } from "./Timeline";
import { EditorBreadcrumbs } from "./EditorBreadcrumbs";
import { FeedbackComposer } from "./FeedbackComposer";
import { FeedbackComment, feedbackAvatarColors } from "./FeedbackComment";
import { avatarInitials } from "./ui";
import { AnnotatedPreview } from "./AnnotatedPreview";
import { DrawingAttachment } from "./DrawingAttachment";
import type { EditorState, ElementInfo, Stroke, DrawingContext, ChatReference, Entry } from "./types";
import { subtitleOperation } from "@/lib/editor/slash-commands.mjs";
import { useHydrated } from "./clock";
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
  const hydrated = useHydrated();
  const data = store.data;
  const preview = store.preview;
  const viewingHistory = Boolean(store.viewedCheckpoint);
  const [panel, setPanel] = useState<"chat" | "history" | "feedback" | "brief" | "subtitles" | "assets" | "share" | null>("chat");
  const [choiceEditor, setChoiceEditor] = useState<{ id: string; nonce: number } | null>(null);
  const [chatMode, setChatMode] = useState<"edit" | "ask">(initial.chatHistory?.redo?.request.mode || "edit");
  const [workflowsOpen, setWorkflowsOpen] = useState(false);
  const [prompt, setPrompt] = useState(initial.chatHistory?.redo?.request.text || "");
  const [references, setReferences] = useState<ChatReference[]>(initial.chatHistory?.redo?.request.references || []);
  const [uploading, setUploading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const range = store.selectionRange;
  const [drawing, setDrawing] = useState(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [drawingContext, setDrawingContext] = useState<DrawingContext | null>(null);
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
  const [suggestedContext, setSuggestedContext] = useState<Pick<ChatReference, "kind" | "id"> | null>(null);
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
  const hasConversation = data.messages.some((entry) => entry.role === "user" || entry.role === "assistant" && Boolean(entry.text));
  const hasFeedback = data.messages.some((entry) => entry.role === "comment" && !entry.replyTo);
  const reviewerColors = feedbackAvatarColors(data.messages);
  const exporting = data.busy && data.run?.kind === "export";
  const exportReady = Boolean(data.export && data.export.checkpointId === data.current?.id && data.current?.signature?.slice(0, 12) === data.preview.revision && !data.busy);
  const shareVersionIndex = data.checkpoints.findIndex((version) => version.id === data.current?.id);
  const shareVersion = shareVersionIndex < 0 ? undefined : { ...data.checkpoints[shareVersionIndex], number: data.checkpoints.length - shareVersionIndex };
  function openPanel(next: typeof panel) {
    setPanel(next);
    if (next === "history" && data.checkpoints[0]) void store.loadVersionDiff(data.checkpoints[0].id);
    if (next === "chat" || next === "feedback") store.setMode(next === "chat" ? "edit" : "feedback");
  }
  const resolutions = new Map(data.messages.filter((entry) => entry.role === "resolution").map((entry) => [entry.commentId, entry.resolved]));
  const unresolved = data.messages.filter((entry) => entry.role === "comment" && !entry.replyTo && !(resolutions.get(entry.id) ?? entry.resolved));
  const visible = edit
    ? data.messages.filter((m) => ["user", "assistant"].includes(m.role))
    : unresolved.flatMap((entry) => [entry, ...data.messages.filter((reply) => reply.role === "comment" && reply.replyTo === entry.id)]);
  const suggestedReferences = choices.filter((reference) =>
    (reference.kind === "layer" && reference.id === store.selection?.id ||
      reference.kind === "scene" && reference.id === store.selection?.sceneId ||
      reference.kind === suggestedContext?.kind && reference.id === suggestedContext.id)
    && !usedReferences.some((item) => item.kind === reference.kind && item.id === reference.id))
    .sort((a, b) => ["layer", "scene", "annotation"].indexOf(a.kind) - ["layer", "scene", "annotation"].indexOf(b.kind));
  function addContext(reference: ChatReference) {
    if (!usedReferences.some((item) => item.kind === reference.kind && item.id === reference.id)) {
      setReferences((current) => [...current.filter((item) => item.kind !== reference.kind || item.id !== reference.id), reference]);
      setPrompt((current) => `${current.trimEnd()}${current.trim() ? " " : ""}${reference.token} `);
    }
    queueMicrotask(() => {
      const input = chatInput.current;
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
    });
  }
  const undoableRuns = new Map(data.messages.filter((entry) => entry.runId && data.chatHistory?.undoableTurns.includes(entry.id)).map((entry) => [entry.runId!, entry.id]));
  const finalResponses = new Map(data.messages.filter((entry) => entry.role === "assistant" && entry.runId).map((entry) => [entry.runId!, entry.id]));
  async function submit(text = prompt, controlReferences?: ChatReference[]): Promise<boolean> {
    if (viewingHistory || preparing || (!text.trim() && !recording)) return false;
    const actionText = text.trim().replace(/^@clippy\b\s*/i, "");
    const guidanceCommand = /^\/(brief|brand)(?:\s|$)/i.test(actionText);
    if (guidanceCommand && data.busy) { store.setError("Wait for the current edit to finish before updating project guidance."); return false; }
    if (actionText === "/workflows") { setPrompt(""); setWorkflowsOpen(true); return true; }
    if (/^\/compare(?:\s|$)/.test(actionText)) {
      const result = await store.act("compare", { text, references: usedReferences });
      if (result) { setPrompt(""); setReferences([]); chatScroll.current?.followLatest(); }
      return Boolean(result);
    }
    const commentReferences = usedReferences.filter((reference) => reference.kind === "annotation");
    const comment = commentReferences.length === 1 ? data.messages.find((entry) => entry.id === commentReferences[0].id) : null;
    const commentAnchor = comment?.selection || data.messages.find((entry) => entry.id === comment?.replyTo)?.selection;
    const selected = controlReferences !== undefined ? null : usedReferences.some((reference) => reference.kind === "layer" && reference.id === store.selection?.id || reference.kind === "scene" && `scene:${reference.id}` === store.selection?.id) ? store.selection : commentAnchor;
    const selectedRange = controlReferences !== undefined ? null : store.selectionRange;
    setPreparing(true);
    try {
      const snapshot = guidanceCommand ? null : await store.readViewContext();
      const visibleScene = snapshot && preview.scenes?.find((item) => snapshot.time >= item.start && snapshot.time < item.start + item.duration);
      const selection = {
        ...selected,
        name: selected?.name || (selectedRange ? "Selected range" : controlReferences === undefined && drawingContext ? drawingContext.sceneName : "Whole video"),
        time: selectedRange?.start ?? selected?.time ?? selected?.start ?? (controlReferences === undefined ? drawingContext?.time : undefined) ?? snapshot?.time ?? store.time,
        ...(selectedRange ? { end: selectedRange.end } : {}),
      };
      const viewContext = snapshot && {
        ...snapshot,
        sceneId: visibleScene?.id,
      };
      const body = { text: text.trim(), mode: controlReferences !== undefined ? "edit" : chatMode, selection, strokes: controlReferences !== undefined ? [] : strokes, drawing: controlReferences !== undefined ? null : drawingContext, recording: controlReferences !== undefined ? null : recording, replyTo: controlReferences === undefined && commentReferences.some((reference) => reference.id === replyTo) ? replyTo : null, viewContext,
        references: controlReferences ?? usedReferences,
      };
      chatScroll.current?.followLatest();
      const result = await store.act(data.busy ? "steer" : "run", body);
      if (result) {
        if (controlReferences === undefined) { setPrompt(""); setReferences([]); changeStrokes([]); setRecording(null); setReplyTo(null); setSuggestedContext(null); }
        else { store.setSelection(null); openPanel("chat"); }
        store.clearRange();
      }
      return Boolean(result);
    } catch (error) { store.setError(String(error)); return false; }
    finally { setPreparing(false); }
  }
  async function subtitleCommand(text: string) {
    openPanel("chat");
    setChatMode("edit");
    const subtitles = subtitleOperation(text);
    if (subtitles) return store.act("command", { ...subtitles.operation, revision: preview.revision, request: text });
    const ids = new Set(preview.subtitles?.map((track) => track.id));
    return submit(text, choices.filter((choice) => choice.kind === "layer" && ids.has(choice.id)));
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
        changeStrokes(request.selection?.strokes || request.strokes || [], request.selection?.drawing || request.drawing || drawingAt(request.selection?.time || 0, request.revision));
        setRecording(request.selection?.recording || request.recording || null);
        setReplyTo(request.feedbackId || null);
        store.restoreRequest(request.selection || null);
      } else if (prompt === result.request.text) { setPrompt(""); setReferences([]); changeStrokes([]); setRecording(null); setReplyTo(null); store.setSelection(null); }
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
  function drawingAt(time = store.time, revision = store.preview.revision): DrawingContext {
    const frame = store.preview;
    const atScene = frame.scenes?.find((item) => time >= item.start && time < item.start + item.duration);
    return { time, revision, sceneId: atScene?.id, sceneName: atScene?.name || "Video", width: frame.width || 1920, height: frame.height || 1080,
      checkpointId: store.viewedCheckpoint || data.checkpoints.find((item) => item.signature?.startsWith(revision || "missing"))?.id || null };
  }
  function changeStrokes(next: Stroke[], context?: DrawingContext) {
    setStrokes(next);
    setDrawingContext((current) => next.length ? context || current || drawingAt() : null);
    store.setReviewStrokes(next);
  }
  function inspectFeedback(entry: Entry) {
    setSuggestedContext({ kind: "annotation", id: entry.id });
    if (entry.revision && entry.revision !== preview.revision) {
      const previous = data.checkpoints.find((checkpoint) => checkpoint.signature?.startsWith(entry.revision!));
      if (previous) void store.viewCheckpoint(previous.id, { time: entry.selection?.time || 0 });
    } else if (entry.selection) {
      store.select(entry.selection); store.seek(entry.selection.time ?? entry.selection.start ?? 0);
    }
    changeStrokes(entry.strokes || [], entry.drawing || entry.selection?.drawing || drawingAt(entry.selection?.time || 0, entry.revision));
  }
  function attachFeedback(entry: Entry, fix = false) {
    const reference = choices.find((item) => item.kind === "annotation" && item.id === entry.id);
    if (!reference) return;
    openPanel("chat");
    if (!fix) { addContext(reference); return; }
    setChatMode("edit");
    setReferences([reference]);
    const text = entry.demo ? (entry.text || "").replace(/^\[Demo(?: · AI voice)?\]\s*/, "") : entry.text || entry.transcript || "";
    setPrompt(`Fix this feedback: ${reference.token}\n\n${text}`);
    setReplyTo(entry.id);
    store.restoreRequest(entry.selection || data.messages.find((parent) => parent.id === entry.replyTo)?.selection || null);
    changeStrokes(entry.strokes || [], entry.drawing || entry.selection?.drawing || drawingAt(entry.selection?.time || 0, entry.revision));
    queueMicrotask(() => chatInput.current?.focus());
  }
  async function viewDrawing() {
    if (!drawingContext) return;
    if (drawingContext.checkpointId && drawingContext.revision !== preview.revision)
      await store.viewCheckpoint(drawingContext.checkpointId, { time: drawingContext.time });
    else store.seek(drawingContext.time);
  }
  function selectElement(el: ElementInfo) {
    store.select(el, !viewingHistory && edit);
  }
  function selectScene(item: NonNullable<EditorState["preview"]["scenes"]>[number]) {
    store.select({
      id: "scene:" + item.id,
      kind: "scene",
      duration: item.duration,
      name: item.name,
      sceneId: item.id,
      start: item.start,
      selector: '[data-composition-id="' + item.id + '"]',
    });
  }
  function inspectReference(reference: ChatReference) {
    setSuggestedContext(reference);
    if (reference.kind === "scene") {
      const item = scenes.find((scene) => scene.id === reference.id);
      if (item) selectScene(item);
    } else if (reference.kind === "layer") {
      const item = preview.elements?.find((element) => element.id === reference.id);
      if (item) selectElement(item);
    } else if (reference.kind === "transcript") {
      const quote = data.preview.transcripts?.find((item) => item.id === reference.id);
      if (quote?.start !== null && quote?.start !== undefined) store.seek(quote.start);
    } else if (reference.kind === "video") store.setSelection(null);
  }
  return (
    <div className="clean-video-editor editor-shell">
      <AppNavigation project={data.project} actions={<>
          <ExportMenu projectId={data.project.id} ready={exportReady} rendering={exporting}
            disabled={viewingHistory || (data.busy && !exporting)} failed={data.run?.kind === "export" && ["failed", "cancelled", "interrupted"].includes(data.run.status)}
            onRender={async () => Boolean(await store.act("export"))}
            onCopy={async () => Boolean(await store.act("clipboard"))}
            onCancel={() => void store.act("cancel")} />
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
        <NavigationHints side="left"><nav className="editor-panel-rail" aria-label="Editor panels">
          {([
            ["brief", "Brief & choices", ShieldCheck, "Set the brief and choices Clippy must preserve."],
            ["history", "Version history", History, "Review changes, compare cuts, or restore a saved version."],
            ["chat", "Clippy", Sparkles, "Ask questions or edit the video with AI."],
            ["feedback", `Feedback (${unresolved.length})`, MessageSquareMore, "Read and respond to video feedback."],
            ["subtitles", "Subtitles", Captions, "Show, hide, or change the style of spoken captions."],
            ["assets", "Assets", FolderOpen, "Browse, add, replace, or delete the files this video uses."],
            ["share", "Share", Share2, "Create a link for others to watch and review this video."],
          ] as const).map(([id, label, Icon, description]) => (
              <button key={id} className={panel === id ? "active" : ""}
                aria-label={label} data-nav-label={label} data-nav-description={description} aria-pressed={panel === id}
                disabled={id === "share" && (data.busy || viewingHistory)}
                onClick={() => openPanel(panel === id ? null : id)}>
                {id === "chat" ? <ClippyIcon size={22} /> : <Icon size={20} strokeWidth={1.6} />}
                {id === "feedback" && unresolved.length > 0 && <span className="editor-rail-badge">{unresolved.length}</span>}
              </button>
          ))}
          <button className={`editor-rail-annotate ${drawing ? "active" : ""}`}
            aria-label="Annotate" data-nav-label="Annotate" data-nav-description="Draw directly on the video to show what you mean." aria-pressed={drawing}
            aria-expanded={drawing} aria-controls="editor-annotation-tools" disabled={data.busy}
            onClick={() => {
              setDrawing(!drawing);
              if (!drawing) store.command("pause");
            }}>
            <Pencil size={20} strokeWidth={1.6} />
            {strokes.length > 0 && <span className="editor-rail-badge">{strokes.length}</span>}
          </button>
          <button className="editor-panel-collapse" aria-label={panel ? "Collapse sidebar" : "Expand sidebar"}
            data-nav-label={panel ? "Collapse sidebar" : "Expand sidebar"} data-nav-description={panel ? "Hide the panel to give the video more room." : "Reopen Clippy and the editing panels."} onClick={() => openPanel(panel ? null : "chat")}>
            {panel ? <PanelRightClose size={19} /> : <PanelRightOpen size={19} />}
          </button>
        </nav></NavigationHints>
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
                src={`/api/editor/projects/${data.project.id}/preview?${store.viewedCheckpoint ? "checkpoint=" + store.viewedCheckpoint : "v=" + preview.revision}&bridge=5`}
                onLoad={() => store.command("seek", { time: store.time })}
              />
            </AnnotatedPreview>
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
          layerNames={data.layerNames}
          layerNamingFailed={store.layerNamingFailed}
          hiddenLayers={store.hiddenLayers}
          onRenameLayer={async (id, name) => {
            if (!await store.act("layer-names", { action: "rename", id, name })) throw new Error(store.error);
          }}
          onToggleLayer={(id) => store.toggleLayer(id)}
          onNewLayer={() => {
            openPanel("chat"); setChatMode("edit");
            setPrompt((current) => `${current.trimEnd()}${current.trim() ? "\n\n" : ""}Add a new layer for `);
            queueMicrotask(() => { const input = chatInput.current; input?.focus(); input?.setSelectionRange(input.value.length, input.value.length); });
          }}
          onSeek={(time) => store.seek(time)}
          onRange={(start, end) => store.setRange(start, end)}
          onClearRange={() => store.clearRange()}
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
            diffs={store.versionDiffs} loading={store.diffRequests}
            review={store.review ? { versionId: store.review.diff.afterId, changeId: store.review.changeId } : undefined}
            onLoadChanges={(id) => void store.loadVersionDiff(id)}
            onCompare={(id, changeId) => { changeStrokes([]); void store.reviewVersion(id, changeId); }}
            onChatCompare={async (id) => { if (await store.act("compare", { ids: [id, data.current?.id] })) openPanel("chat"); }}
            onRestore={async (id) => { if (await store.act("restore", { id })) await store.viewCheckpoint(null); }} />
        </div>
        <div className="editor-version-panel" hidden={panel !== "brief"}>
          <BriefPanel key={`${choiceEditor?.id || "overview"}:${choiceEditor?.nonce || 0}`} brief={data.brief || { revision: null, text: "", choices: [] }} preview={data.preview} disabled={data.busy || viewingHistory} initialChoiceId={choiceEditor?.id}
            templates={data.templates} onSaveTemplate={async (input) => Boolean(await store.act("templates", input))}
            onSave={async (input) => Boolean(await store.act("brief", input))} />
        </div>
        <div className="editor-version-panel" hidden={panel !== "subtitles"}>
          <SubtitlesPanel preview={preview} disabled={data.busy || viewingHistory}
            onCommand={subtitleCommand} />
        </div>
        <div className="editor-version-panel" hidden={panel !== "assets"}>
          <AssetsPanel assets={data.preview.assets || []} disabled={data.busy || viewingHistory}
            fileUrl={(file) => `/api/editor/projects/${data.project.id}/files/${file.split("/").map(encodeURIComponent).join("/")}`}
            onUpload={async (files) => { try { for (const file of files) await store.upload(file); } catch (error) { store.setError(String(error)); } }}
            onReplace={async (asset, file) => { try { await store.replaceAsset(asset.path, file); } catch (error) { store.setError(String(error)); } }}
            onDelete={async (asset) => { await store.act("assets/delete", { path: asset.path }); }}
            onReference={(asset) => { openPanel("chat"); addContext(assetReference(asset)); }} />
        </div>
        <div className="editor-version-panel" hidden={panel !== "share"}>
          <SharePanel disabled={data.busy || viewingHistory} version={shareVersion} onCreate={async (options) => {
            const result = await store.act("shares", options);
            return result ? location.origin + result.url : null;
          }} />
        </div>
        <aside className={`editor-right ${edit ? "editor-chat-panel" : "editor-feedback-panel"}`} data-has-conversation={hasConversation} data-has-feedback={hasFeedback} hidden={panel !== "chat" && panel !== "feedback"}>
          <div className="editor-panel-title">
            <strong>
              {edit ? "Clippy" : "Feedback"}
            </strong>
            {(data.busy || !edit) && <p>{data.busy ? "Working…" : "Point, draw, or record a comment."}</p>}
          </div>
          <ChatMessages controller={chatScroll} enabled={edit}>
            {visible.length ? (
              visible.map((entry) => entry.role === "comment" ? (
                <FeedbackComment key={entry.id} entry={entry} projectId={data.project.id} disabled={data.busy}
                  color={reviewerColors.get(avatarInitials(entry.author || "You"))}
                  hasRequestedEdit={data.messages.some((message) => message.feedbackId === entry.id)}
                  onInspect={() => inspectFeedback(entry)} onReference={inspectReference}
                  onAddToChat={() => attachFeedback(entry)}
                  onReply={() => { setFeedbackReplyTo(entry.id); queueMicrotask(() => document.querySelector<HTMLElement>('[aria-label="Reply Editor"]')?.focus()); }}
                  onDone={() => { void store.act("resolve", { id: entry.id }); }} onViewEdit={() => openPanel("chat")}
                  onFix={() => attachFeedback(entry, true)} />
              ) : (
                <div className={"editor-message " + entry.role} key={entry.id}>
                  <header>
                    {entry.author || (entry.role === "assistant" ? "✦ Clippy" : "You")}
                    <time>
                      {hydrated && new Date(entry.at).toLocaleTimeString([], {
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
                        } else if (entry.selection) {
                          store.select(entry.selection);
                          store.seek(entry.selection.time ?? entry.selection.start ?? 0);
                        }
                        changeStrokes(entry.strokes || [], entry.drawing || entry.selection?.drawing || drawingAt(entry.selection?.time || 0, entry.revision));
                      }}
                    >
                      {entry.strokes?.length ? <Pencil size={11} aria-label="Includes drawing" /> : null}
                      {entry.selection.name} ·{" "}
                      {stamp(entry.selection.time || 0)}
                      {entry.selection.end !== undefined
                        ? "–" + stamp(entry.selection.end)
                        : ""}
                    </button>
                  )}
                  {entry.text ? <p>{entry.text}</p> : null}
                  {entry.guidanceProposal && <GuidanceProposal proposal={entry.guidanceProposal} applied={data.messages.some((item) => item.appliedProposalId === entry.id)} disabled={data.busy || viewingHistory} stale={entry.guidanceProposal.revision !== data.brief?.revision}
                    onApply={async () => Boolean(await store.act("brief", { action: "proposal", proposalId: entry.id, revision: data.brief?.revision }))} />}
                  {entry.comparison && <ComparisonPlayer projectId={data.project.id} versions={entry.comparison} />}
                  {entry.role === "user" && entry.runId && !visible.slice(visible.indexOf(entry) + 1).some((later) => later.role === "user" && later.runId === entry.runId) && <AgentActivity entries={data.messages} runId={entry.runId} versions={data.checkpoints} busy={data.busy && data.run?.id === entry.runId} onReview={(id) => { openPanel("history"); void store.loadVersionDiff(id); }} />}
                  {entry.visuals?.map((visual) => <video key={visual.file.key} className="editor-feedback-video" controls src={visual.file.url} />)}
                  {entry.attachments?.map((file) => <a key={file.key} href={file.url} target="_blank" rel="noreferrer">{file.name}</a>)}
                  {entry.references && entry.references.length > 0 && <div className="editor-message-references">{entry.references.map((reference) => <button type="button" key={`${reference.kind}:${reference.id}`} title={`${referenceNames[reference.kind]}: ${reference.label}`} onClick={() => inspectReference(reference)}>{reference.kind === "transcript" ? "“" + reference.label + "”" : reference.label}</button>)}</div>}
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
                  {entry.role === "assistant" && entry.text && <ChatResponseActions text={entry.text}
                    undoDisabled={data.busy || preparing || viewingHistory}
                    onError={(message) => store.setError(message)}
                    onUndo={entry.runId && finalResponses.get(entry.runId) === entry.id && undoableRuns.has(entry.runId) ? () => void changeTurn("chat-undo", undoableRuns.get(entry.runId!)) : undefined} />}
                </div>
              ))
            ) : !edit && <div className="editor-empty">{hasFeedback ? "All feedback resolved." : "No comments yet."}</div>}
          </ChatMessages>
          <div className="editor-feedback-docked" hidden={edit}>
            {!hasFeedback && <div className="editor-feedback-welcome"><strong>Add feedback to improve the video</strong><p>Leave the first comment, mark a moment, or share a voice note.</p></div>}
            <FeedbackComposer store={store} strokes={strokes} replyTo={feedbackReplyTo}
              drawingContext={drawingContext} onRemoveDrawing={() => changeStrokes([])} onViewDrawing={() => void viewDrawing()}
              onSubmitted={() => { changeStrokes([]); setFeedbackReplyTo(null); setDrawing(false); openPanel("feedback"); }} />
          </div>
          {edit && <form
            className="editor-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {suggestedReferences.length > 0 && <div className="editor-context-suggestions" aria-label="Suggested context">
              {suggestedReferences.map((reference) => <button type="button" key={`${reference.kind}:${reference.id}`}
                aria-label={`Add ${reference.label} to context`} title={`Add ${referenceNames[reference.kind].toLowerCase()} to context`}
                onClick={() => addContext(reference)}><Plus size={11} /><span>{reference.label}</span></button>)}
            </div>}
            {strokes.length > 0 && drawingContext && <DrawingAttachment projectId={data.project.id} context={drawingContext} strokes={strokes}
              disabled={data.busy || preparing} onRemove={() => changeStrokes([])} onView={() => void viewDrawing()} />}
            <ChatInput inputRef={chatInput} onReference={(reference) => { const quote = data.preview.transcripts?.find((item) => item.id === reference.id); if (reference.kind === "transcript" && quote?.start !== null && quote?.start !== undefined) { store.command("pause"); store.seek(quote.start); } }} workflows={data.workflows} onManageWorkflows={() => setWorkflowsOpen(true)} value={prompt} references={usedReferences} choices={choices} visibleReferences={visibleReferences}
              onChange={setPrompt} onReferencesChange={setReferences} onSubmit={() => void submit()}
              disabled={viewingHistory || uploading || preparing}
              placeholder={viewingHistory ? "Return to the current version to edit…" : data.busy ? "Steer Clippy…" : chatMode === "ask" ? "Ask, @ for context" : "Edit, / for actions, @ for context"} />
            {range && <div className="context-chip"><Clock3 size={12} />{stamp(range.start)}–{stamp(range.end)}<button type="button" aria-label="Clear selected range" onClick={() => store.clearRange()}>×</button></div>}
            <div className="editor-compose-actions">
              <div className="editor-compose-left">
              <Menu label={<>{chatMode === "edit" ? <Pencil size={13} /> : <MessageSquareMore size={13} />}<span>{chatMode === "edit" ? "Edit" : "Ask"}</span><ChevronDown size={11} /></>} title="Chat mode" className="editor-chat-mode">
                <MenuItem icon="Pencil" disabled={data.busy} onClick={() => setChatMode("edit")}>Edit</MenuItem>
                <MenuItem icon="MessageSquare" disabled={data.busy} onClick={() => setChatMode("ask")}>Ask</MenuItem>
              </Menu>
              {data.chatHistory?.redo && <button type="button" className="editor-turn-redo" aria-label="Redo turn" title="Restore the undone turns" disabled={data.busy || preparing || viewingHistory} onClick={() => void changeTurn("chat-redo")}><Redo2 size={14} /></button>}
              </div>
              <div className="editor-compose-right">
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
                className={`editor-chat-voice ${recorder ? "recording" : recording ? "attached" : ""}`}
                aria-label={recorder ? "Stop recording" : recording ? "Voice attached" : "Voice note"}
                title={recorder ? "Stop recording" : recording ? "Voice attached" : "Voice note"}
                aria-pressed={Boolean(recorder)}
                disabled={data.busy || viewingHistory}
                onClick={() => void record()}
              >
                {recorder ? <Square size={12} fill="currentColor" /> : <Mic size={17} />}
              </button>
              <button
                className="primary editor-send-button"
                aria-label={data.busy ? "Send direction" : "Send to Clippy"}
                title={data.busy ? "Send direction" : "Send to Clippy"}
                disabled={preparing || uploading || viewingHistory || (!prompt.trim() && !recording)}
              ><ArrowUp size={18} /></button>
              </div>
            </div>
          </form>}
        </aside>
      </div>
      </div>
      {workflowsOpen && <WorkflowsDialog value={data.workflows || { revision: null, items: [] }} onClose={() => setWorkflowsOpen(false)} onSave={async (value) => Boolean(await store.act("workflows", value))} />}
    </div>
  );
}
