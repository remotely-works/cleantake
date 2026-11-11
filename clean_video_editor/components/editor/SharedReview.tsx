"use client";
import { useCallback, useRef, useState } from "react";
import { FeedbackComment, feedbackAvatarColors } from "./FeedbackComment";
import { AnnotatedPreview } from "./AnnotatedPreview";
import type { Entry, Stroke } from "./types";
import "./editor.css";
type Shared = {
  project?: { id: string; name: string };
  messages?: Entry[];
  access?: string;
  duration?: number;
  width?: number;
  height?: number;
  error?: string;
  locked?: boolean;
};
export function SharedReview({
  token,
  initial,
}: {
  token: string;
  initial: Shared;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [playing, setPlaying] = useState(false);
  const [data, setData] = useState(initial);
  function control(action: string, time = 0) {
    frame.current?.contentWindow?.postMessage(
      {
        source: "hf-parent",
        type: "control",
        action,
        timeSeconds: time,
        frame: Math.round(time * 30),
        protocolVersion: 1,
        capabilities: ["seconds-time", "rational-fps"],
        fps: { numerator: 30, denominator: 1 },
      },
      location.origin,
    );
  }
  const bindFrame = useCallback((node: HTMLIFrameElement | null) => {
    frame.current = node;
    if (!node) return;
    const ready = (event: MessageEvent) => {
      if (event.source !== node.contentWindow || event.origin !== location.origin) return;
      if (event.data?.source === "hf-preview" && ["ready", "assets-ready"].includes(event.data.type)) control("seek", 0);
    };
    window.addEventListener("message", ready);
    return () => window.removeEventListener("message", ready);
  }, []);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [time, setTime] = useState(0);
  const [end, setEnd] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const colors = feedbackAvatarColors(data.messages || []);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  async function act(action: string, body: unknown) {
    const response = await fetch("/api/editor/shares/" + token + "/" + action, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const value = await response.json();
    if (!response.ok) {
      setError(value.error);
      return;
    }
    const refreshed = await fetch("/api/editor/shares/" + token, {
      cache: "no-store",
    });
    setData(await refreshed.json());
    setText("");
    setError("");
  }
  return (
    <main className="clean-video-editor">
      <div className="editor-library">
        <header>
          <span className="editor-brand">clean_video</span>
          <span>Shared review</span>
        </header>
        <h1>{data.project?.name || "Video review"}</h1>
        {data.locked ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act("unlock", { password });
            }}
          >
            <label>
              Review passphrase{" "}
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button>Open review</button>
          </form>
        ) : data.error ? (
          <p>{data.error}</p>
        ) : (
          <>
            <AnnotatedPreview style={{ width: "100%", aspectRatio: `${data.width || 16}/${data.height || 9}` }} drawing={false} disabled strokes={strokes} onChange={setStrokes} onDrawingChange={() => {}}><iframe
              ref={bindFrame}
              title="Shared video"
              src={"/api/editor/shares/" + token + "/preview"}
              style={{ width: "100%", aspectRatio: `${data.width || 16}/${data.height || 9}`, border: 0 }}
            /></AnnotatedPreview>
            <div className="editor-playback">
              <button
                onClick={() => {
                  control(playing ? "pause" : "play");
                  setPlaying(!playing);
                }}
              >
                {playing ? "Pause" : "Play"}
              </button>
              <input
                aria-label="Shared video position"
                type="range"
                min="0"
                max={data.duration || 30}
                step=".04"
                onChange={(e) => {
                  setTime(Number(e.target.value));
                  control("seek", Number(e.target.value));
                  setPlaying(false);
                }}
              />
            </div>
            <p>This is the latest completed shared cut.</p>
            {data.messages?.map((entry) => <FeedbackComment key={entry.id} entry={entry} projectId={data.project!.id} color={colors.get(entry.author || "")}
              onInspect={() => { setStrokes(entry.strokes || []); control("seek", entry.selection?.time || 0); setTime(entry.selection?.time || 0); }}
              onReply={data.access === "comment" ? () => { setReplyTo(entry.id); setTime(entry.selection?.time || 0); } : undefined} />)}
            {data.access === "comment" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void act("comments", { text, author: name || "Guest", timestamp: time, ...(end ? { endTimestamp: Number(end) } : {}), replyTo });
                }}
              >
                <label>Your name<input aria-label="Your name" value={name} onChange={(event) => setName(event.target.value)} /></label>
                <label>Time<input aria-label="Feedback time" type="number" min="0" max={data.duration} step="0.1" value={time} onChange={(event) => setTime(Number(event.target.value))} /></label>
                <label>End time<input aria-label="Feedback end time" type="number" min={time} max={data.duration} step="0.1" value={end} onChange={(event) => setEnd(event.target.value)} /></label>
                {replyTo && <button type="button" onClick={() => setReplyTo(null)}>Cancel reply</button>}
                <textarea
                  aria-label="Shared feedback"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  style={{ width: "100%" }}
                />
                <button disabled={!text.trim()}>Add comment</button>
              </form>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </main>
  );
}
