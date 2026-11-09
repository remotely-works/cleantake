"use client";
import { transferAttachment } from "@/lib/product/upload";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import { RichEditor } from "./rich-editor";
import { useProduct, Icon, IconButton, Menu, MenuItem, Avatar } from "./ui";
import { Recorder, transcribeBlob, type RecordingServices } from "./recorder";
import { timestamp, type Feedback, type MediaFile, type Stroke, type Label } from "@/lib/product/types";

export type FeedbackDraft = Omit<Feedback, "id" | "createdAt" | "updatedAt" | "authorId">;
export type ComposerProps = {
  versionId: string;
  time: number;
  strokes: Stroke[];
  onSubmitted: () => void;
  replyTo?: string;
  onRecording?: (value: boolean) => void;
  docked?: boolean;
  onDockChange?: (value: boolean) => void;
  onActivate?: () => void;
  anchorTarget?: HTMLElement | null;
  disabled?: boolean;
};
export type ComposerServices = {
  data: {
    members: { name: string }[];
    labels: Label[];
    assets: { id: string; name: string; deletedAt?: string }[];
  };
  notify: (message: string) => void;
  upload: RecordingServices["upload"];
  recording: RecordingServices;
  submit: (draft: FeedbackDraft) => Promise<unknown>;
};
export function Composer(props: ComposerProps) {
  const { data, store, notify } = useProduct();
  const upload: RecordingServices["upload"] = (blob, name, progress) => transferAttachment(blob, name, store, progress);
  return <ComposerCore {...props} services={{
    data, notify, upload,
    submit: (draft) => store.mutate("feedback", "POST", draft),
    recording: {
      notify, upload,
      transcribe: (file) => store.mutate("transcribe", "POST", { url: file.url }),
    },
  }} />;
}

export function ComposerCore({
  versionId,
  time,
  strokes,
  onSubmitted,
  replyTo,
  onRecording,
  docked = false,
  onDockChange,
  onActivate,
  anchorTarget,
  services,
  disabled = false,
}: ComposerProps & { services: ComposerServices }) {
  const { data, notify } = services;
  const [body, setBody] = useState("");

  const [busy, setBusy] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [anchor, setAnchor] = useState<"time" | "range" | "general">("time");
  const [end, setEnd] = useState(time + 5);
  const [draftTime, setDraftTime] = useState<number | null>(null);
  const anchorTime = draftTime ?? strokes[0]?.startTimestamp ?? time;
  const [recording, setRecording] = useState<MediaFile | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [reviewMoments, setReviewMoments] = useState<Feedback["reviewMoments"]>(
    [],
  );
  const [visuals, setVisuals] = useState<Feedback["visuals"]>([]);
  const [waveform, setWaveform] = useState<number[]>([]);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [segments, setSegments] = useState<
    { text: string; start: number; end: number }[]
  >([]);
  const [attachments, setAttachments] = useState<MediaFile[]>([]);
  const [active, setActive] = useState(false);
  const [slash, setSlash] = useState(false);
  const [mention, setMention] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const editor = useRef<Editor | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const commandMenu = useRef<HTMLDivElement>(null);
  const hasDraft = Boolean(
    body.trim() ||
    recording ||
    attachments.length ||
    strokes.length ||
    tags.length,
  );
  const canSubmit =
    !disabled &&
    !isRecording &&
    !busy &&
    !uploadStatus &&
    Boolean(body.trim() || recording || attachments.length || strokes.length);
  function setDraft(value: string) {
    setBody(value);
    editor.current?.commands.setContent(value, {
      contentType: "markdown",
      emitUpdate: false,
    });
  }
  function removeTrigger() {
    const value = editor.current;
    if (!value) return;
    const position = value.state.selection.from;
    if (
      position > 0 &&
      /[/@]/.test(value.state.doc.textBetween(position - 1, position))
    )
      value.commands.deleteRange({ from: position - 1, to: position });
  }
  function handleInsertText(value: string) {
    removeTrigger();
    editor.current
      ?.chain()
      .focus()
      .insertContent(value, { contentType: "markdown" })
      .run();
    setSlash(false);
    setMention(false);
  }
  function block(kind: "heading" | "bullet" | "ordered") {
    removeTrigger();
    const chain = editor.current?.chain().focus();
    if (kind === "heading") chain?.toggleHeading({ level: 2 }).run();
    if (kind === "bullet") chain?.toggleBulletList().run();
    if (kind === "ordered") chain?.toggleOrderedList().run();
    setSlash(false);
  }
  function toggleTag(id: string) {
    setTags((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }
  function activate() {
    setDraftTime((current) => current ?? strokes[0]?.startTimestamp ?? time);
    setActive(true);
    onActivate?.();
  }
  async function addFiles(files: FileList) {
    setUploadStatus("Uploading...");
    try {
      for (const file of Array.from(files)) {
        const uploaded = await services.upload(
          file,
          file.name,
          (percent) => setUploadStatus(`Uploading ${percent}%`),
        );
        if (file.type.startsWith("audio/")) {
          setRecording(uploaded);
          try {
            const text = await transcribeBlob(file, setUploadStatus);
            setTranscript(text);
            setDraft(text);
          } catch (error) {
            notify(
              error instanceof Error
                ? error.message
                : "Add a transcript manually",
            );
          }
        } else setAttachments((current) => [...current, uploaded]);
      }
    } catch (error) {
      notify(String(error));
    } finally {
      setUploadStatus("");
    }
  }
  async function submit() {
    setBusy(true);
    try {
      await services.submit({
        versionId,
        anchor,
        body,
        transcript,
        segments,
        visuals,
        waveform,
        recordingDuration,
        reviewMoments,
        timestamp:
          replyTo || anchor === "general"
            ? 0
            : (reviewMoments?.[0]?.videoTime ?? anchorTime),
        endTimestamp: anchor === "range" ? end : undefined,
        tags: replyTo ? [] : tags,
        replyTo: replyTo || null,
        strokes: replyTo ? [] : strokes,
        recording: recording || undefined,
        attachments,
      });
      setDraft("");
      setDraftTime(null);
      setTranscript("");
      setRecording(null);
      setVisuals([]);
      setWaveform([]);
      setSegments([]);
      setRecordingDuration(0);
      setReviewMoments([]);
      setAttachments([]);
      setTags([]);
      setActive(false);
      onDockChange?.(false);
      onSubmitted();
      notify(replyTo ? "Reply Added" : "Feedback Added");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Could not save feedback",
      );
    } finally {
      setBusy(false);
    }
  }
  const anchorMenu = (
    <Menu
      label={
        <span className="anchor-chip">
          <Icon name="Clock" size={14} />
          {anchor === "general"
            ? "General"
            : anchor === "range"
              ? `${timestamp(anchorTime)}–${timestamp(end)}`
              : timestamp(anchorTime)}
          <Icon name="ChevronDown" size={12} />
        </span>
      }
      title="Feedback Timestamp"
    >
      <MenuItem onClick={() => setAnchor("time")}>
        Timestamp {timestamp(anchorTime)}
      </MenuItem>
      <MenuItem onClick={() => {
        setEnd(Math.max(end, anchorTime + 5));
        setAnchor("range");
      }}>Time Range</MenuItem>
      <MenuItem onClick={() => setAnchor("general")}>General Comment</MenuItem>
    </Menu>
  );
  return (
    <div
      className={`composer ${replyTo ? "reply-composer" : ""} ${active ? "active" : ""} ${hasDraft ? "has-draft" : ""} ${tags.length ? "has-labels" : ""} ${docked ? "docked" : ""} ${isRecording ? "recording" : ""}`}
    >
      <div className="composer-author">
        <span>
          <Avatar name={data.members[0]?.name} size={24} />
          {data.members[0]?.name || "You"}
        </span>
        {anchorMenu}
      </div>
      <div className="composer-input-area">
        <RichEditor
          editorRef={editor}
          label={replyTo ? "Reply Editor" : "Comment Editor"}
          placeholder={
            replyTo
              ? "Write a reply..."
              : active || docked
                ? "Press / for commands"
                : "Leave Feedback.."
          }
          onFocus={activate}
          onChange={(value) => {
            setBody(value);
            const plain =
              editor.current?.state.doc.textBetween(
                0,
                editor.current.state.selection.from,
                "\n",
              ) || "";
            setSlash(/(?:^|\s)\/$/.test(plain));
            setMention(/(?:^|\s)@$/.test(plain));
          }}
          onSubmit={() => {
            if (canSubmit) void submit();
          }}
          onEscape={() => {
            setSlash(false);
            setMention(false);
            if (!hasDraft) setActive(false);
            editor.current?.commands.blur();
          }}
          onMenuKey={(event) => {
            if (
              !(slash || mention) ||
              !["ArrowDown", "ArrowUp", "Enter"].includes(event.key)
            )
              return false;
            const items = Array.from(
              commandMenu.current?.querySelectorAll<HTMLButtonElement>(
                "button",
              ) || [],
            );
            if (!items.length) return false;
            event.preventDefault();
            const current = items.findIndex(
              (item) => item.dataset.active === "true",
            );
            if (event.key === "Enter") items[Math.max(0, current)].click();
            else {
              const next =
                event.key === "ArrowDown"
                  ? (current + 1) % items.length
                  : current < 0
                    ? items.length - 1
                    : (current + items.length - 1) % items.length;
              items.forEach((item, index) => {
                item.dataset.active = String(index === next);
              });
              items[next].scrollIntoView({ block: "nearest" });
            }
            return true;
          }}
        />
        {!replyTo && hasDraft && !docked && (
          <IconButton
            icon="Maximize"
            label="Expand Feedback Editor"
            className="expand-editor"
            size={14}
            onClick={() => onDockChange?.(true)}
          />
        )}
        {(slash || mention) && (
          <div
            className="editor-suggestions"
            ref={commandMenu}
            role="listbox"
            aria-label="Command Menu"
          >
            {mention ? (
              [
                ...data.members.map((value) => ({
                  name: value.name,
                  value: `@${value.name.replaceAll(" ", "_")} `,
                })),
                ...data.assets
                  .filter((value) => !value.deletedAt)
                  .map((value) => ({
                    name: value.name,
                    value: `[${value.name}](/a/${value.id}) `,
                  })),
              ].map((value) => (
                <button
                  role="option"
                  aria-selected={false}
                  key={value.value}
                  data-insert={value.value}
                  onClick={(event) =>
                    handleInsertText(event.currentTarget.dataset.insert || "")
                  }
                >
                  {value.name}
                </button>
              ))
            ) : (
              <>
                <div className="menu-caption">Labels</div>
                {data.labels.map((label) => (
                  <button
                    role="option"
                    aria-selected={tags.includes(label.id)}
                    key={label.id}
                    onClick={() => {
                      removeTrigger();
                      toggleTag(label.id);
                      setSlash(false);
                    }}
                  >
                    <span
                      className="color-dot"
                      style={{ background: label.color }}
                    />
                    {label.name}
                    {tags.includes(label.id) && <Icon name="Check" size={14} />}
                  </button>
                ))}
                <div className="separator" />
                <div className="menu-caption">Blocks</div>
                <button
                  role="option"
                  aria-selected={false}
                  onClick={() => block("heading")}
                >
                  <Icon name="Heading2" />
                  Heading<span>#</span>
                </button>
                <button
                  role="option"
                  aria-selected={false}
                  onClick={() => block("bullet")}
                >
                  <Icon name="List" />
                  Bulleted List<span>−</span>
                </button>
                <button
                  role="option"
                  aria-selected={false}
                  onClick={() => block("ordered")}
                >
                  <Icon name="ListOrdered" />
                  Numbered List<span>1.</span>
                </button>
                <button
                  role="option"
                  aria-selected={false}
                  onClick={() => {
                    removeTrigger();
                    setSlash(false);
                    fileInput.current?.click();
                  }}
                >
                  <Icon name="Image" />
                  Image
                </button>
              </>
            )}
          </div>
        )}
        {recording && (
          <div className="recording-attachment">
            {recording.mime.startsWith("video/") ? (
              <video src={recording.url} controls />
            ) : (
              <audio src={recording.url} controls />
            )}
            <IconButton
              icon="X"
              label="Remove Recording"
              onClick={() => {
                setRecording(null);
                setTranscript("");
                setReviewMoments([]);
                setSegments([]);
                setVisuals([]);
                setWaveform([]);
              }}
            />
            {transcript && <span className="muted small">Transcribed</span>}
          </div>
        )}
        {attachments.length > 0 && (
          <div className="attachment-previews">
            {attachments.map((file) => (
              <div key={file.key}>
                {file.mime.startsWith("image/") ? (
                  <img src={file.url} alt={file.name} />
                ) : (
                  <Icon name="File" />
                )}
                <span>{file.name}</span>
                <IconButton
                  icon="X"
                  label={`Remove ${file.name}`}
                  onClick={() =>
                    setAttachments((current) =>
                      current.filter((value) => value.key !== file.key),
                    )
                  }
                />
              </div>
            ))}
          </div>
        )}
        {strokes.length > 0 && !replyTo && (
          <span className="drawing-attached">
            <Icon name="Pencil" size={12} />
            {strokes.length} drawing{" "}
            {strokes.length === 1 ? "stroke" : "strokes"}
          </span>
        )}
      </div>
      <div className="composer-labels">
        <span>Labels</span>
        {tags.map((id) => {
          const label = data.labels.find((value) => value.id === id);
          return (
            label && (
              <button key={id} className="label" onClick={() => toggleTag(id)}>
                <span
                  className="color-dot"
                  style={{ background: label.color }}
                />
                {label.name}
                <Icon name="X" size={10} />
              </button>
            )
          );
        })}
        <Menu label="" icon="Plus" title="Add Label">
          {data.labels.map((label) => (
            <MenuItem key={label.id} onClick={() => toggleTag(label.id)}>
              <span className="color-dot" style={{ background: label.color }} />
              {tags.includes(label.id) ? "✓ " : ""}
              {label.name}
            </MenuItem>
          ))}
        </Menu>
      </div>
      {!replyTo && (
        <div className="composer-media">
          <Recorder
            services={services.recording}
            onStateChange={(value) => {
              setIsRecording(value);
              if (value) activate();
              onRecording?.(value);
            }}
            onRecorded={(value) => {
              setRecording(value.file);
              setReviewMoments(value.reviewMoments || []);
              setTranscript(value.transcript);
              setDraft(value.organized || value.transcript);
              setSegments(value.segments || []);
              setVisuals(value.visuals || []);
              setWaveform(value.waveform || []);
              setRecordingDuration(value.duration || 0);
              setActive(true);
            }}
          />
          {!isRecording && (
            <div className="screen-recorder-tools">
              <button
                className="record-screen"
                aria-label="Record Screen to Show References"
                title="Record Screen to Show References"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent("flask-record-screen"))
                }
              >
                <img src="/images/recorder-screen.svg" alt="" />
              </button>
              <Menu label="" icon="ChevronDown" title="Video Options">
                <MenuItem
                  icon="Monitor"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent("flask-record-screen"))
                  }
                >
                  Screen and Voice
                </MenuItem>
                <MenuItem
                  icon="Camera"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent("flask-record-camera"))
                  }
                >
                  Camera and Voice
                </MenuItem>
              </Menu>
            </div>
          )}
        </div>
      )}
      <div className="composer-actions">
        <small className="composer-status" role="status">
          {uploadStatus}
        </small>
        {(active || hasDraft || docked || replyTo) && (
          <IconButton
            icon="Plus"
            label="Open Add Menu"
            size={20}
            onClick={() => {
              activate();
              if (!slash)
                editor.current?.chain().focus().insertContent("/").run();
              setSlash(true);
            }}
          />
        )}
        <button
          className="send-feedback"
          aria-label={replyTo ? "Send Reply" : "Submit Feedback"}
          disabled={!canSubmit}
          onClick={() => void submit()}
        >
          <Icon
            name={
              busy
                ? "LoaderCircle"
                : hasDraft || docked
                  ? "ArrowUp"
                  : "ArrowRight"
            }
            size={18}
          />
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        aria-label="Feedback Attachments"
        onChange={(event) => {
          if (event.target.files) void addFiles(event.target.files);
          event.target.value = "";
        }}
      />
      {!replyTo &&
        anchorTarget &&
        (active || hasDraft || docked) &&
        createPortal(
          <div className="feedback-anchor-controls">
            <Icon name="Pin" size={16} />
            <div className="anchor-segments">
              <button
                className={anchor !== "general" ? "selected" : ""}
                onClick={() => setAnchor("time")}
              >
                <Icon name="Clock" size={14} />
                {anchor === "range"
                  ? `${timestamp(anchorTime)}–${timestamp(end)}`
                  : timestamp(anchorTime)}
              </button>
              <button
                className={anchor === "general" ? "selected" : ""}
                onClick={() => setAnchor("general")}
              >
                General
              </button>
              <Menu label="" icon="ChevronDown" title="Anchor Options">
                <MenuItem onClick={() => {
                  setEnd(Math.max(end, anchorTime + 5));
                  setAnchor("range");
                }}>
                  Time Range
                </MenuItem>
                <MenuItem onClick={() => setAnchor("time")}>Timestamp</MenuItem>
              </Menu>
            </div>
            {anchor === "range" && (
              <input
                type="number"
                aria-label="Range end (seconds)"
                className="range-end"
                min={anchorTime}
                value={end}
                onChange={(event) => setEnd(Number(event.target.value))}
              />
            )}
          </div>,
          anchorTarget,
        )}
    </div>
  );
}
