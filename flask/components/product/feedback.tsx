"use client";
import { transferAttachment } from "@/lib/product/upload";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import { RichEditor } from "./rich-editor";
import {
  useProduct,
  Icon,
  IconButton,
  Menu,
  MenuItem,
  Avatar,
  Pill,
  ago,
  copyText,
} from "./ui";
import { Markdown } from "./markdown";
import { Recorder, transcribeBlob } from "./recorder";
import {
  timestamp,
  type Feedback,
  type MediaFile,
  type Stroke,
} from "@/lib/product/types";

export function Composer({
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
}: {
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
}) {
  const { data, store, notify } = useProduct();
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
        const uploaded = await transferAttachment(
          file,
          file.name,
          store,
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
      await store.mutate("feedback", "POST", {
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
                <div className="separator" />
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
      <button
        className="mobile-type-feedback"
        aria-label="Type Feedback"
        onClick={() => {
          activate();
          requestAnimationFrame(() => editor.current?.commands.focus());
        }}
      >
        T
      </button>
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
export function FeedbackCard({
  feedback,
  selected,
  onOpen,
  onSeek,
  onDraw,
  onRecordingTime,
  detail = false,
  editable = true,
  allowReply = true,
}: {
  feedback: Feedback;
  selected?: boolean;
  onOpen: () => void;
  onSeek: (time: number) => void;
  onDraw: (strokes: Stroke[]) => void;
  onRecordingTime?: (time: number) => void;
  detail?: boolean;
  editable?: boolean;
  allowReply?: boolean;
}) {
  const { data, store, notify } = useProduct();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(feedback.body);
  const [reply, setReply] = useState(false);
  const [raw, setRaw] = useState(false);
  const recordingPlayer = useRef<HTMLMediaElement | null>(null);
  const visualPlayer = useRef<HTMLVideoElement | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordingPlaying, setRecordingPlaying] = useState(false);
  const activeVisual = feedback.visuals?.find(
    (clip) => recordingTime >= clip.start && recordingTime < clip.end,
  );
  const replies = data.feedback.filter((v) => v.replyTo === feedback.id);
  const author = data.members.find((v) => v.id === feedback.authorId);
  async function update(body: Partial<Feedback>) {
    try {
      await store.mutate(`feedback/${feedback.id}`, "PATCH", body);
    } catch (error) {
      notify(String(error));
    }
  }
  const toggleTag = (id: string) =>
    void update({
      tags: feedback.tags.includes(id)
        ? feedback.tags.filter((v) => v !== id)
        : [...feedback.tags, id],
    });
  return (
    <article
      className={`feedback-card ${selected ? "selected" : ""}`}
      onMouseEnter={() => onDraw(feedback.strokes)}
      onMouseLeave={() => {
        if (!selected) onDraw([]);
      }}
    >
      <header>
        <Avatar name={author?.name} color={author?.color} />
        <span>
          <small>{ago(feedback.createdAt)}</small>{" "}
          {author?.name.split(" ")[0] || "John"}
        </span>
        <button
          className="time-chip"
          onClick={() => {
            onSeek(feedback.timestamp);
            onDraw(feedback.strokes);
          }}
        >
          {feedback.anchor === "general"
            ? "General"
            : timestamp(feedback.timestamp)}
          {feedback.endTimestamp ? `–${timestamp(feedback.endTimestamp)}` : ""}
        </button>
        <Menu label="" title="More">
          <MenuItem
            icon="Link"
            onClick={() =>
              void copyText(
                `${location.origin}/a/${feedback.versionId}?pin=1&comment=${feedback.id}`,
                notify,
              )
            }
          >
            Copy Link to This Feedback
          </MenuItem>
          <MenuItem
            icon="Copy"
            onClick={() => void copyText(feedback.body, notify)}
          >
            Copy Feedback
          </MenuItem>
          {editable && (
            <>
              <MenuItem
                icon="Pencil"
                onClick={() => {
                  setDraft(feedback.body);
                  setEditing(true);
                }}
              >
                Edit
              </MenuItem>
              <MenuItem
                icon="Clock"
                onClick={() => {
                  const value = prompt(
                    "Timestamp in seconds",
                    String(feedback.timestamp),
                  );
                  if (value !== null && !Number.isNaN(Number(value)))
                    void update({ timestamp: Number(value) });
                }}
              >
                Change Timestamp
              </MenuItem>
              <MenuItem
                icon="Trash2"
                danger
                onClick={async () => {
                  await store.mutate(`feedback/${feedback.id}`, "DELETE");
                  notify("Feedback Deleted");
                }}
              >
                Delete
              </MenuItem>
            </>
          )}
        </Menu>
      </header>
      {editing ? (
        <div className="feedback-edit">
          <textarea
            aria-label="Edit Feedback"
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Pill onClick={() => setEditing(false)}>Cancel</Pill>
          <Pill
            primary
            onClick={async () => {
              await update({ body: draft });
              setEditing(false);
            }}
          >
            Save
          </Pill>
        </div>
      ) : (
        <div
          className="feedback-copy"
          onClick={() => {
            if (!detail) {
              onSeek(feedback.timestamp);
              onDraw(feedback.strokes);
            }
          }}
        >
          <Markdown
            onRecordingTime={(value) => {
              if (recordingPlayer.current) {
                recordingPlayer.current.currentTime = value;
                void recordingPlayer.current.play();
              }
            }}
            text={raw ? feedback.transcript : feedback.body}
            onTime={onSeek}
          />
        </div>
      )}
      {feedback.recording && (
        <div className="feedback-recording">
          {feedback.recording.mime.startsWith("video/") ? (
            <video
              ref={(node) => {
                recordingPlayer.current = node;
              }}
              src={feedback.recording.url}
              controls
              onTimeUpdate={(event) => {
                setRecordingTime(event.currentTarget.currentTime);
                onRecordingTime?.(event.currentTarget.currentTime);
              }}
            />
          ) : (
            <audio
              ref={(node) => {
                recordingPlayer.current = node;
              }}
              src={feedback.recording.url}
              controls
              onTimeUpdate={(event) => {
                setRecordingTime(event.currentTarget.currentTime);
                onRecordingTime?.(event.currentTarget.currentTime);
              }}
              onPlay={() => {
                setRecordingPlaying(true);
                if (visualPlayer.current) void visualPlayer.current.play();
              }}
              onPause={() => {
                setRecordingPlaying(false);
                visualPlayer.current?.pause();
              }}
            />
          )}
          {activeVisual && (
            <video
              className="visual-clip"
              src={activeVisual.file.url}
              muted
              autoPlay={recordingPlaying}
              ref={(node) => {
                visualPlayer.current = node;
                if (
                  node &&
                  Math.abs(
                    node.currentTime - (recordingTime - activeVisual.start),
                  ) > 0.2
                )
                  node.currentTime = Math.max(
                    0,
                    recordingTime - activeVisual.start,
                  );
              }}
            />
          )}
          {!!feedback.waveform?.length && (
            <div className="audio-waveform">
              {feedback.waveform.map((height, index) => (
                <button
                  key={index}
                  aria-label={`Recording ${index + 1}`}
                  style={{
                    height: `${Math.max(10, height * 100)}%`,
                    opacity:
                      index / feedback.waveform!.length <
                      recordingTime / (feedback.recordingDuration || 1)
                        ? 1
                        : 0.35,
                  }}
                  onClick={() => {
                    if (recordingPlayer.current) {
                      recordingPlayer.current.currentTime =
                        (index / feedback.waveform!.length) *
                        (feedback.recordingDuration || 0);
                      void recordingPlayer.current.play();
                    }
                  }}
                />
              ))}
            </div>
          )}
          {raw && !!feedback.segments?.length && (
            <div className="transcript-segments">
              {feedback.segments.map((segment, index) => (
                <button
                  key={index}
                  onClick={() => {
                    if (recordingPlayer.current) {
                      recordingPlayer.current.currentTime = segment.start;
                      void recordingPlayer.current.play();
                    }
                  }}
                >
                  <span>{timestamp(segment.start)}</span>
                  {segment.text}
                </button>
              ))}
            </div>
          )}
          {feedback.transcript && (
            <button
              className="subtle"
              onClick={() => setRaw((value) => !value)}
            >
              {raw ? "Organized Feedback" : "Verbatim Transcript"}
            </button>
          )}
        </div>
      )}
      {feedback.attachments.map((file) => (
        <a
          key={file.key}
          className="feedback-file"
          href={file.url}
          target="_blank"
          rel="noreferrer"
        >
          {file.mime.startsWith("image/") ? (
            <img src={file.url} alt={file.name} />
          ) : (
            <>
              <Icon name="File" />
              {file.name}
              <Icon name="Download" size={13} />
            </>
          )}
        </a>
      ))}
      {feedback.strokes.length > 0 && (
        <button
          className="subtle"
          onClick={() => {
            onSeek(feedback.timestamp);
            onDraw(feedback.strokes);
          }}
        >
          <Icon name="Pencil" size={12} />
          Show Drawing
        </button>
      )}
      {!feedback.replyTo && (
        <footer>
          <div className="tag-row">
            {feedback.tags.map((id) => {
              const label = data.labels.find((v) => v.id === id);
              return (
                label && (
                  <button
                    key={id}
                    style={{ color: label.color }}
                    disabled={!editable}
                    onClick={() => toggleTag(id)}
                  >
                    <Icon
                      name={
                        label.category === "Completed"
                          ? "CheckCircle2"
                          : "Square"
                      }
                      size={12}
                    />
                    {label.name}
                  </button>
                )
              );
            })}
            {editable && !feedback.tags.includes("done") && (
              <button className="add-done" onClick={() => toggleTag("done")}>
                <Icon name="Check" size={12} />
                Done
              </button>
            )}
            {editable && (
              <Menu label="" icon="Plus" title="Labels">
                {data.labels.map((label) => (
                  <MenuItem key={label.id} onClick={() => toggleTag(label.id)}>
                    <span
                      className="color-dot"
                      style={{ background: label.color }}
                    />
                    {feedback.tags.includes(label.id) ? "✓ " : ""}
                    {label.name}
                  </MenuItem>
                ))}
              </Menu>
            )}
          </div>
          <div className="feedback-actions">
            <button onClick={onOpen}>Open</button>
            {allowReply && (
              <button
                onClick={() => {
                  setReply(true);
                  if (!detail) onOpen();
                }}
              >
                Reply
              </button>
            )}
          </div>
        </footer>
      )}
      {replies.map((value) => (
        <div className="reply-card" key={value.id}>
          <header>
            <Avatar size={18} />
            <small>{ago(value.createdAt)} John</small>
            <Menu label="" title="Reply Options">
              <MenuItem
                icon="Copy"
                onClick={() => void copyText(value.body, notify)}
              >
                Copy Reply
              </MenuItem>
              {editable && (
                <MenuItem
                  icon="Trash2"
                  danger
                  onClick={async () => {
                    await store.mutate(`feedback/${value.id}`, "DELETE");
                    notify("Reply Deleted");
                  }}
                >
                  Delete
                </MenuItem>
              )}
            </Menu>
          </header>
          <Markdown text={value.body} onTime={onSeek} />
        </div>
      ))}
      {allowReply && (detail || reply) && !feedback.replyTo && (
        <Composer
          versionId={feedback.versionId}
          time={feedback.timestamp}
          strokes={[]}
          replyTo={feedback.id}
          onSubmitted={() => setReply(false)}
        />
      )}
    </article>
  );
}
