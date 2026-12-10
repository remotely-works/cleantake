"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { FeedRefresh } from "./FeedRefresh";

type Props = {
  orgSlug: string;
  job: { id: string; repo_full_name?: string; pr_number?: number; pr_title?: string; pr_url?: string; status: string; error?: string; duration_seconds?: number; width?: number; height?: number; thumbnail_storage_key?: string; slack_message_ts?: string };
  initialComments: { id: string; author_name: string; timestamp_seconds: number; body: string }[];
};

export function CloudReview({ orgSlug, job, initialComments }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [comments, setComments] = useState(initialComments);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function addComment(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const ts = Number((videoRef.current?.currentTime || 0).toFixed(2));
    const res = await fetch(`/v1/renders/${job.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timestamp_seconds: ts, body: draft }),
    });
    const out = await res.json();
    if (!res.ok) { setErr(out.error || "Sign in to leave comments"); return; }
    setComments((prev) => [...prev, out.comment]);
    setDraft("");
  }

  if (job.status !== "completed") {
    const active = job.status === "queued" || job.status === "running";
    return <main className="workpage">
      {active && <FeedRefresh />}
      <Link href={`/${orgSlug}`}>← Video feed</Link>
      <header className="page-head"><h1>{job.pr_title || "Cloud render"}</h1></header>
      <section className="panel inset"><h2>{job.status === "queued" ? "Queued" : job.status === "running" ? "Generating video" : "Render failed"}</h2>
        <p>{active ? "This page updates when the video is ready." : job.error || "The renderer did not produce a video."}</p>
      </section>
    </main>;
  }
  return (
    <main className="review-grid">
      <section style={{ background: "#fff", borderRadius: 20, border: "1px solid rgba(25,25,24,0.1)", padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Link href={`/${orgSlug}`} style={{ color: "#656461", textDecoration: "none", fontSize: 13 }}>← {orgSlug}</Link>
          <div style={{ display: "flex", gap: 8 }}>
            <a href={`/v1/renders/${job.id}/video`} download={`${job.id}.mp4`} style={{ padding: "7px 14px", borderRadius: 999, background: "#191918", color: "#fff", textDecoration: "none", fontSize: 12.5, fontWeight: 500 }}>Download MP4</a>
            {job.thumbnail_storage_key && (
              <a href={`/v1/renders/${job.id}/thumbnail`} download={`${job.id}.jpg`} style={{ padding: "7px 14px", borderRadius: 999, background: "#eeeeea", color: "#191918", textDecoration: "none", fontSize: 12.5, fontWeight: 500 }}>Thumbnail JPG</a>
            )}
          </div>
        </div>
        <h1 style={{ margin: 0, fontSize: 22 }}>
          {job.repo_full_name || orgSlug}{job.pr_number ? ` #${job.pr_number}` : ""}{job.pr_title ? ` — ${job.pr_title}` : ""}
        </h1>
        <video
          ref={videoRef}
          controls
          poster={job.thumbnail_storage_key ? `/v1/renders/${job.id}/thumbnail` : undefined}
          src={`/v1/renders/${job.id}/video`}
          style={{ width: "100%", borderRadius: 14, background: "#111" }}
        />
        <div style={{ fontSize: 12.5, color: "#656461" }}>
          Status: <strong>{job.status}</strong> · {job.width || 1920}×{job.height || 1080} · {job.duration_seconds ? `${job.duration_seconds.toFixed(1)}s` : "—"}
          {job.slack_message_ts && " · Posted to #video-pr-updates"}
        </div>
      </section>

      <aside style={{ background: "#fff", borderRadius: 20, border: "1px solid rgba(25,25,24,0.1)", padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Frame Comments</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
          {comments.length ? comments.map((c) => (
            <button key={c.id} type="button" onClick={() => { if (videoRef.current) videoRef.current.currentTime = c.timestamp_seconds; }} style={{ textAlign: "left", padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(25,25,24,0.08)", background: "#fbfbfa", cursor: "pointer" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#656461", marginBottom: 4 }}>
                <strong>{c.author_name}</strong>
                <span style={{ color: "#6e56cf", fontFamily: "ui-monospace, Menlo, monospace" }}>{c.timestamp_seconds.toFixed(1)}s</span>
              </div>
              <div style={{ fontSize: 13.5, color: "#191918" }}>{c.body}</div>
            </button>
          )) : <p style={{ margin: 0, fontSize: 13, color: "#a3a29d" }}>No comments yet. Pause at any frame to leave feedback.</p>}
        </div>
        <form onSubmit={addComment} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} placeholder="Leave feedback at current timestamp…" style={{ padding: 10, borderRadius: 12, border: "1px solid rgba(25,25,24,0.16)", fontFamily: "inherit", fontSize: 13 }} />
          <button type="submit" style={{ padding: "9px 14px", borderRadius: 999, border: 0, background: "#191918", color: "#fff", fontSize: 13, fontWeight: 500, cursor: "pointer" }}>Post comment</button>
          {err && <div style={{ fontSize: 12, color: "#cc272d" }}>{err}</div>}
        </form>
      </aside>
    </main>
  );
}
