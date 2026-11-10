"use client";
import { useRef, useState } from "react";
import { Composer } from "./composer";
export { Composer } from "./composer";
import {
  useProduct,
  Icon,
  Menu,
  MenuItem,
  Avatar,
  Pill,
  ago,
  copyText,
} from "./ui";
import { Markdown } from "./markdown";
import {
  timestamp,
  type Feedback,
  type Stroke,
} from "@/lib/product/types";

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
