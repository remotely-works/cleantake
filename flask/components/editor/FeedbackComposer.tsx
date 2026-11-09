"use client";
import { useRef, useState } from "react";
import { Minimize2 } from "lucide-react";
import { ComposerCore, type ComposerServices, type FeedbackDraft } from "../product/composer";
import type { Label, MediaFile } from "@/lib/product/types";
import defaultLabels from "@/lib/product/default-labels.json";
import type { EditorStore } from "./store";
import type { Stroke } from "./types";

type Props = {
  store: EditorStore;
  strokes: Stroke[];
  replyTo: string | null;
  onSubmitted: () => void;
  docked: boolean;
  onDockChange: (docked: boolean) => void;
};
export function FeedbackComposer({ store, strokes, replyTo, onSubmitted, docked, onDockChange }: Props) {
  const [anchorTarget, setAnchorTarget] = useState<HTMLDivElement | null>(null);
  const [notice, setNotice] = useState("");
  const transcripts = useRef(new Map<string, string>());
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
    const result = await store.act("comments", {
      text: draft.body, tags: draft.tags, anchor: draft.anchor, checkpointId: store.viewedCheckpoint,
      selection: draft.anchor === "general" ? null : {
        ...store.selection,
        name: store.selection?.name || "Video",
        time: draft.timestamp,
        ...(draft.anchor === "range" ? { end: draft.endTimestamp } : {}),
      },
      strokes: draft.strokes, replyTo: draft.replyTo,
      recording: draft.recording?.key, recordingMedia: draft.recording,
      visuals: draft.visuals, attachments: draft.attachments,
      transcript: draft.transcript, reviewMoments: draft.reviewMoments,
      waveform: draft.waveform, recordingDuration: draft.recordingDuration,
    });
    if (!result) throw new Error(store.error || "Could not save feedback");
  }
  const services: ComposerServices = {
    data: { members: [{ name: "You" }], labels: defaultLabels as Label[], assets: [] },
    notify: setNotice,
    upload,
    submit,
    recording: {
      notify: setNotice, upload,
      transcribe: async (file) => ({ transcript: transcripts.current.get(file.key) || "", organized: "", segments: [] }),
    },
  };
  return (
    <div className="editor-feedback-composer">
      {docked && <div className="editor-panel-title editor-annotations-title">
        <h2>Annotations</h2>
        <button aria-label="Float annotations" title="Return to video" onClick={() => onDockChange(false)}><Minimize2 size={16} /></button>
      </div>}
      {replyTo && <small className="editor-feedback-reply">Replying to feedback</small>}
      {notice && <small className="editor-feedback-notice" role="status">{notice}</small>}
      <div className="editor-feedback-anchor" ref={setAnchorTarget} />
      <fieldset disabled={store.data.busy}>
        <ComposerCore versionId={store.preview.revision || store.data.project.id}
          services={services} disabled={store.data.busy} time={store.time} anchorTarget={docked ? null : anchorTarget}
          docked={docked} onDockChange={onDockChange}
          replyTo={replyTo || undefined}
          strokes={strokes.map((stroke, index) => ({ ...stroke, id: `stroke-${index}`, width: 3, startTimestamp: store.time }))}
          onActivate={() => store.command("pause")}
          onRecording={(active) => store.setReviewRecording(active)}
          onSubmitted={onSubmitted} />
      </fieldset>
    </div>
  );
}
