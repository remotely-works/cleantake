"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";

type Repo = {
  id: string; name: string; videos: boolean; slack: boolean;
  frequency: string; channelName: string; channelId: string; channelLabel: string; customChannel: boolean;
};

function ChannelEditor({ repo, sharedName, pending, error, close, save }: {
  repo: Repo; sharedName: string; pending: boolean; error: string; close: () => void; save: (patch: object) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(repo.channelName);
  const [id, setId] = useState(repo.channelId);
  const unchanged = name.trim().replace(/^#/, "") === repo.channelName.replace(/^#/, "") && id.trim() === repo.channelId;
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="channel-editor" aria-labelledby="channel-title" onClose={close}
    onCancel={e => { if (pending) e.preventDefault(); }}>
    <form onSubmit={e => {
      e.preventDefault();
      if (!unchanged) save({ slack_channel_name_override: name, slack_channel_override: id });
    }}>
      <header><h2 id="channel-title">Edit Slack channel</h2><p className="muted">{repo.name}</p></header>
      <label>Channel name<input required name="name" value={name} onChange={e => setName(e.target.value)} maxLength={81} placeholder="#video-pr-updates" /></label>
      <label>Channel ID<input required name="channel" value={id} onChange={e => setId(e.target.value)} placeholder="C0123456789" /></label>
      <p className="muted">Slack uses the ID for delivery. Copy it from the channel details and invite the CleanTake bot.</p>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        {repo.customChannel && <button type="button" className="restore-channel" disabled={pending}
          onClick={() => save({ slack_channel_override: null, slack_channel_name_override: null })}>
          {sharedName ? `Use ${sharedName}` : "Remove override"}</button>}
        <button type="button" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</button>
        <button className="primary" disabled={pending || unchanged}>Save channel</button>
      </div>
    </form>
  </dialog>;
}

function RepositoryRow({ repo, admin, pending, save, editChannel }: {
  repo: Repo; admin: boolean; pending: boolean; save: (patch: object) => void; editChannel: () => void;
}) {
  const [frequency, setFrequency] = useState(repo.frequency);
  const dirty = frequency !== repo.frequency;
  const disabled = pending || !admin;
  function toggle(field: "videos" | "slack") {
    return <button className="toggle" role="switch" aria-checked={repo[field]}
      aria-label={`${field === "videos" ? "PR videos" : "Slack updates"} for ${repo.name}`}
      disabled={disabled} onClick={() => save({ [field === "videos" ? "pr_videos_enabled" : "slack_notifications_enabled"]: !repo[field] })}>
      {repo[field] ? "On" : "Off"}</button>;
  }
  return <tr>
    <th scope="row">{repo.name}</th>
    <td>{toggle("videos")}</td>
    <td><select aria-label={`Frequency for ${repo.name}`} value={frequency} disabled={disabled} onChange={e => setFrequency(e.target.value)}>
      <option value="pr_open">Every PR open</option><option value="pr_merge">Every PR merge</option>
      <option value="daily">Daily</option><option value="weekly">Weekly · Mon</option>
    </select></td>
    <td>{toggle("slack")}</td>
    <td>{admin ? <button className="channel-name" disabled={pending} aria-haspopup="dialog"
      aria-label={`Edit Slack channel for ${repo.name}: ${repo.channelLabel}`} onClick={editChannel}>
      {repo.channelLabel}<Pencil size={14} aria-hidden="true" /></button> : repo.channelLabel}</td>
    {admin && <td><button className={dirty ? "primary" : ""} disabled={pending || !dirty}
      onClick={() => save({ video_frequency: frequency })} aria-label={`Save frequency for ${repo.name}`}>Save</button></td>}
  </tr>;
}

export function Repositories({ slug, owner, installed, installationUrl, admin, repos, sharedName }: {
  slug: string; owner: string | null; installed: boolean; installationUrl: string; admin: boolean; repos: Repo[]; sharedName: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<Repo | null>(null);
  function refreshOnReturn() {
    window.addEventListener("focus", () => router.refresh(), { once: true });
  }
  function update(path: string, method: string, body?: object) {
    start(async () => {
      setNotice("");
      try {
        const res = await fetch(`/v1/org/repos${path}`, { method, headers: { "Content-Type": "application/json", "X-CleanTake-Org": slug }, body: JSON.stringify(body) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Repository update failed.");
        setEditing(null);
        setNotice(path === "/sync" ? `Synced ${data.total} repositories from GitHub.` : `Saved ${data.repository.full_name}.`);
        router.refresh();
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Repository update failed.");
        if (path === "/sync") router.refresh();
      }
    });
  }
  return <main className="workpage">
    <header className="page-head"><h1>Repositories</h1>{admin && owner && <div className="actions">
      <button onClick={() => update("/sync", "POST")} disabled={pending}>Sync from GitHub</button>
      <a className="button primary" href={installationUrl} target="_blank" rel="noopener noreferrer" onClick={refreshOnReturn}>
        {installed ? "Add repositories" : "Install GitHub App"} ↗</a>
    </div>}</header>
    {admin && (owner ? <div className="repo-setup">
      <p>{installed ? "Manage access in" : "Install"} the CleanTake Cloud GitHub App for <strong>{owner}</strong>. Save your selection on GitHub, then sync here if needed.</p>
      <p>Choose a frequency and turn on Videos. For Slack updates, invite the CleanTake bot to the channel and turn on Slack.</p>
    </div> : <p className="notice">Ask a CleanTake administrator to link this workspace to its GitHub organization before adding repositories.</p>)}
    {editing ? <ChannelEditor repo={editing} sharedName={sharedName} pending={pending} error={notice}
      close={() => { setEditing(null); setNotice(""); }}
      save={patch => update("", "PATCH", { repository: editing.id, ...patch })} />
      : notice && <p className="notice" role="status">{notice}</p>}
    <section className="panel table-scroll"><table className="repositories"><caption className="sr-only">Connected repositories</caption>
      <thead><tr><th>Repository</th><th>Videos</th><th>Frequency</th><th>Slack</th><th>Slack channel</th>{admin && <th aria-label="Actions" />}</tr></thead>
      <tbody>{repos.map(repo => <RepositoryRow key={`${repo.id}:${repo.frequency}`}
        repo={repo} admin={admin} pending={pending} editChannel={() => { setNotice(""); setEditing(repo); }}
        save={patch => update("", "PATCH", { repository: repo.id, ...patch })} />)}</tbody></table>
      {!repos.length && <p className="inset muted">No repositories connected.</p>}
    </section>
    <p className="muted">Daily and Monday recaps cover merges in the previous 24 hours or 7 days. Empty periods are skipped.</p>
  </main>;
}
