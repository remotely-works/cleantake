"use client";
import { useRef, useState } from "react";
import "./editor.css";
type Shared = {
  project?: { name: string };
  messages?: { id: string; text: string; author?: string }[];
  access?: string;
  duration?: number;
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
  const [text, setText] = useState("");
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
    <main className="flask-editor">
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
            <iframe
              ref={frame}
              title="Shared video"
              src={"/api/editor/shares/" + token + "/preview"}
              style={{ width: "100%", aspectRatio: "16/9", border: 0 }}
            />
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
                  control("seek", Number(e.target.value));
                  setPlaying(false);
                }}
              />
            </div>
            <p>This is the latest completed shared cut.</p>
            {data.messages?.map((m) => (
              <div className="editor-message" key={m.id}>
                <strong>{m.author || "Teammate"}</strong>
                <p>{m.text}</p>
              </div>
            ))}
            {data.access === "comment" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void act("comments", { text });
                }}
              >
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
