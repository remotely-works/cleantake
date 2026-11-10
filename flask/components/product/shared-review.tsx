"use client";
import { useCallback, useRef, useState } from "react";
import { timestamp } from "@/lib/product/types";

type SharedData = {
  assetName: string;
  link: { allowComments: boolean; allowDownload: boolean };
  version: {
    name: string;
    file: { mime: string; url: string };
    waveform?: string;
    status: string;
    review?: string;
  };
  feedback: {
    id: string;
    body: string;
    timestamp: number;
    endTimestamp?: number;
    replyTo: string | null;
    author: string;
    recording?: { url: string };
    attachments: { name: string; url: string }[];
  }[];
};

export function SharedReview({ id }: { id: string }) {
  const [data, setData] = useState<SharedData | null>(null);
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [time, setTime] = useState(0);
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const player = useRef<HTMLMediaElement | null>(null);
  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const response = await fetch(`/api/shares/${id}/view`, {
          cache: "no-store",
          signal,
        });
        const value = await response.json();
        if (response.status === 401) {
          setLocked(true);
          return;
        }
        if (!response.ok) throw new Error(value.error);
        setData(value);
        setLocked(false);
        setError("");
      } catch (cause) {
        if (!(cause instanceof DOMException && cause.name === "AbortError"))
          setError(String(cause));
      }
    },
    [id],
  );
  const mounted = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) return;
      const controller = new AbortController();
      void load(controller.signal);
      return () => controller.abort();
    },
    [load],
  );
  async function unlock(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch(`/api/shares/${id}/unlock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const value = await response.json();
      if (!response.ok) throw new Error(value.error);
      await load();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch(`/api/shares/${id}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          body,
          timestamp: time,
          ...(end ? { endTimestamp: Number(end) } : {}),
        }),
      });
      const value = await response.json();
      if (!response.ok) throw new Error(value.error);
      setBody("");
      setEnd("");
      await load();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="shared-review" ref={mounted}>
      <header>
        <strong className="wordmark clean-video-wordmark">clean_video</strong>
        <h2>{data?.assetName || "Shared review"}</h2>
      </header>
      {error && <p role="alert">{error}</p>}
      {locked ? (
        <form className="workflow-form shared-gate" onSubmit={unlock}>
          <h3>Enter the review passphrase</h3>
          <input
            aria-label="Review passphrase"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button className="pill primary" disabled={busy}>
            Open review
          </button>
        </form>
      ) : data ? (
        <>
          <div className="shared-media">
            {data.version.status !== "ready" ? (
              <p>
                {data.version.status === "failed"
                  ? "This upload failed."
                  : "This version is still uploading. Refresh when it is ready."}
              </p>
            ) : data.version.file.mime.startsWith("image/") ? (
              <img src={data.version.file.url} alt={data.assetName} />
            ) : data.version.file.mime.startsWith("audio/") ? (
              <>
                <img
                  className="shared-waveform"
                  src={data.version.waveform}
                  alt="Audio waveform"
                />
                <audio
                  ref={(node) => {
                    player.current = node;
                  }}
                  src={data.version.file.url}
                  controls
                  controlsList={
                    data.link.allowDownload ? undefined : "nodownload"
                  }
                  onTimeUpdate={(event) =>
                    setTime(event.currentTarget.currentTime)
                  }
                />
              </>
            ) : (
              <video
                ref={(node) => {
                  player.current = node;
                }}
                src={data.version.file.url}
                controls
                controlsList={
                  data.link.allowDownload ? undefined : "nodownload"
                }
                onTimeUpdate={(event) =>
                  setTime(event.currentTarget.currentTime)
                }
              />
            )}
          </div>
          <div className="workflow-actions">
            <span>{data.version.name}</span>
            {data.link.allowDownload && (
              <a
                className="pill"
                href={`/api/shares/${id}/media?slot=original&download=${encodeURIComponent(data.version.name)}`}
              >
                Download original
              </a>
            )}
            <button className="pill" onClick={() => void load()}>
              Refresh feedback
            </button>
          </div>
          <section className="shared-feedback">
            {data.feedback.map((value) => (
              <article key={value.id}>
                <button
                  onClick={() => {
                    if (player.current) {
                      player.current.currentTime = value.timestamp;
                      setTime(value.timestamp);
                    }
                  }}
                >
                  {timestamp(value.timestamp)}
                  {value.endTimestamp !== undefined
                    ? `–${timestamp(value.endTimestamp)}`
                    : ""}
                </button>
                <strong>{value.author}</strong>
                <p>{value.body}</p>
                {value.recording && (
                  <audio src={value.recording.url} controls />
                )}
                {value.attachments.map((file) => (
                  <a key={file.url} href={file.url}>
                    {file.name}
                  </a>
                ))}
              </article>
            ))}
          </section>
          {data.link.allowComments && (
            <form className="workflow-form shared-feedback" onSubmit={submit}>
              <h3>Add feedback at {timestamp(time)}</h3>
              <label>
                Name
                <input
                  aria-label="Reviewer name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </label>
              <label>
                Feedback
                <textarea
                  aria-label="Shared feedback"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  required
                />
              </label>
              <label>
                Range end in seconds (optional)
                <input
                  aria-label="Feedback range end"
                  type="number"
                  min={time}
                  step="0.01"
                  value={end}
                  onChange={(event) => setEnd(event.target.value)}
                />
              </label>
              <button className="pill primary" disabled={busy || !body.trim()}>
                Post feedback
              </button>
            </form>
          )}
        </>
      ) : (
        !error && <p>Loading review…</p>
      )}
    </div>
  );
}
