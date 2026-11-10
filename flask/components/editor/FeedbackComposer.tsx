"use client";
import { useRef, useState } from "react";
import { ComposerCore, type ComposerServices, type FeedbackDraft, type FeedbackContext } from "../product/composer";
import type { Label, MediaFile } from "@/lib/product/types";
import defaultLabels from "@/lib/product/default-labels.json";
import type { EditorStore } from "./store";
import type { Stroke, DrawingContext } from "./types";
import { DrawingAttachment } from "./DrawingAttachment";
import { referenceChoices } from "./chat-references";

type Props = {
  store: EditorStore;
  strokes: Stroke[];
  replyTo: string | null;
  onSubmitted: () => void;
  drawingContext: DrawingContext | null;
  onRemoveDrawing: () => void;
  onViewDrawing: () => void;
};
export function FeedbackComposer({ store, strokes, replyTo, onSubmitted, drawingContext, onRemoveDrawing, onViewDrawing }: Props) {
  const [notice, setNotice] = useState("");
  const transcripts = useRef(new Map<string, string>());
  const preview = store.preview;
  const duration = preview.duration || 0;
  const contextChoices: FeedbackContext[] = referenceChoices({ ...store.data, preview }).flatMap((reference) => {
    let start: number | undefined;
    let end: number | undefined;
    if (reference.kind === "video") { start = 0; end = duration; }
    else if (reference.kind === "scene" || reference.kind === "layer") {
      const item = (reference.kind === "scene" ? preview.scenes : preview.elements)?.find((item) => item.id === reference.id);
      if (item) { start = item.start; end = item.start + item.duration; }
    } else if (reference.kind === "transcript") {
      const quote = store.data.transcripts?.find((item) => item.id === reference.id);
      if (quote?.start !== null && quote?.start !== undefined) { start = quote.start; end = quote.end ?? quote.start; }
    }
    return start === undefined ? [] : [{ ...reference, start: Math.min(duration, start), end: Math.min(duration, end ?? start) }];
  }).sort((a, b) => ["video", "scene", "layer", "transcript"].indexOf(a.kind) - ["video", "scene", "layer", "transcript"].indexOf(b.kind));
  async function upload(blob: Blob, name: string) {
    const saved = await store.upload(new File([blob], name, { type: blob.type }), true, blob.type.startsWith("audio/"));
    if (saved.warning) setNotice(saved.warning);
    const file: MediaFile = {
      key: saved.path, name, mime: blob.type, size: blob.size,
      url: `/api/editor/projects/${store.data.project.id}/recordings/${encodeURIComponent(saved.path)}`,
    };
    transcripts.current.set(file.key, saved.transcript || "");
    return file;
  }
  async function submit(draft: FeedbackDraft) {
    const scene = preview.scenes?.find((item) => draft.timestamp >= item.start && draft.timestamp < item.start + item.duration);
    const contexts = draft.references || [];
    const target = contexts.length === 1 ? contexts[0] : null;
    const result = await store.act("comments", {
      text: draft.body, tags: draft.tags, anchor: draft.anchor, checkpointId: store.viewedCheckpoint,
      selection: draft.replyTo || draft.anchor === "general" ? null : {
        id: target?.kind === "layer" ? target.id : scene ? `scene:${scene.id}` : undefined,
        kind: target?.kind === "layer" ? "layer" : "scene",
        name: contexts.length ? contexts.map((item) => item.label).join(", ") : scene?.name || "Video",
        sceneId: scene?.id,
        time: draft.timestamp,
        ...(draft.anchor === "range" ? { end: draft.endTimestamp } : {}),
      },
      strokes: draft.strokes, replyTo: draft.replyTo,
      drawing: draft.strokes.length ? drawingContext : null,
      references: contexts,
      recording: draft.recording?.key, recordingMedia: draft.recording,
      visuals: draft.visuals, attachments: draft.attachments,
      transcript: draft.transcript, reviewMoments: draft.reviewMoments,
      waveform: draft.waveform, recordingDuration: draft.recordingDuration,
    });
    if (!result) throw new Error(store.error || "Could not save feedback");
  }
  const services: ComposerServices = {
    data: { members: [{ name: "Jan Carbonell" }], labels: defaultLabels as Label[], assets: [] },
    notify: setNotice,
    upload,
    submit,
    suggestLabels: async (text, signal) => {
      const response = await fetch(`/api/editor/projects/${store.data.project.id}/feedback-labels`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }), signal,
      });
      if (!response.ok) throw new Error("Automatic labels unavailable");
      return (await response.json()).tags;
    },
    recording: {
      notify: setNotice, upload,
      transcribe: async (file) => ({ transcript: transcripts.current.get(file.key) || "", organized: "", segments: [] }),
    },
  };
  return (
    <div className="editor-feedback-composer">
      {replyTo && <small className="editor-feedback-reply">Replying to feedback</small>}
      {notice && <small className="editor-feedback-notice" role="status">{notice}</small>}
      <fieldset disabled={store.data.busy}>
        <ComposerCore versionId={store.preview.revision || store.data.project.id}
          services={services} disabled={store.data.busy} time={store.time} anchorTarget={null}
          docked
          contextChoices={contextChoices} duration={duration}
          replyTo={replyTo || undefined}
          strokes={strokes.map((stroke, index) => ({ ...stroke, id: `stroke-${index}`, width: 3, startTimestamp: drawingContext?.time ?? store.time }))}
          drawingPreview={drawingContext && <DrawingAttachment projectId={store.data.project.id} context={drawingContext} strokes={strokes}
            disabled={store.data.busy} onRemove={onRemoveDrawing} onView={onViewDrawing} />}
          onActivate={() => { setNotice(""); store.command("pause"); }}
          onRecording={(active) => store.setReviewRecording(active)}
          onSubmitted={onSubmitted} />
      </fieldset>
    </div>
  );
}
