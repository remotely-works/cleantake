"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type Repo = {
  id: string; name: string; mode: string; videos: boolean; slack: boolean;
  frequency: string; time: string; channel: string;
};

function RepositoryRow({ repo, admin, pending, save }: {
  repo: Repo; admin: boolean; pending: boolean; save: (patch: object) => void;
}) {
  const [frequency, setFrequency] = useState(repo.frequency);
  const [time, setTime] = useState(repo.time);
  const [channel, setChannel] = useState(repo.channel);
  const scheduled = frequency === "daily" || frequency === "weekly";
  const dirty = frequency !== repo.frequency || (scheduled && time !== repo.time) || channel !== repo.channel;
  const disabled = pending || !admin;
  function toggle(field: "videos" | "slack") {
    return <button className="toggle" role="switch" aria-checked={repo[field]}
      aria-label={`${field === "videos" ? "PR videos" : "Slack updates"} for ${repo.name}`}
      disabled={disabled} onClick={() => save({ [field === "videos" ? "pr_videos_enabled" : "slack_notifications_enabled"]: !repo[field] })}>
      {repo[field] ? "On" : "Off"}</button>;
  }
  return <tr>
    <th scope="row">{repo.name}<small className="muted">{repo.mode === "github_app" ? "GitHub App" : "Webhook"}</small></th>
    <td>{toggle("videos")}</td>
    <td><select aria-label={`Frequency for ${repo.name}`} value={frequency} disabled={disabled} onChange={e => setFrequency(e.target.value)}>
      <option value="pr_open">Every PR open</option><option value="pr_merge">Every PR merge</option>
      <option value="daily">Daily</option><option value="weekly">Weekly · Mon</option>
    </select></td>
    <td>{scheduled ? <input type="time" required form={repo.id} aria-label={`Time in UTC for ${repo.name}`}
      value={time} onChange={e => setTime(e.target.value)} disabled={disabled} /> : "—"}</td>
    <td>{toggle("slack")}</td>
    <td><input aria-label={`Slack channel ID for ${repo.name}`} form={repo.id} placeholder="Default" size={13}
      value={channel} onChange={e => setChannel(e.target.value)} disabled={disabled} /></td>
    {admin && <td><form id={repo.id} onSubmit={e => {
      e.preventDefault();
      if (dirty) save({ video_frequency: frequency, ...(scheduled && { video_time_utc: time }),
        ...(channel !== repo.channel && { slack_channel_override: channel }) });
    }}><button className={dirty ? "primary" : ""} disabled={pending || !dirty} aria-label={`Save settings for ${repo.name}`}>Save</button></form></td>}
  </tr>;
}

export function Repositories({ slug, owner, installationUrl, admin, repos }: { slug: string; owner: string; installationUrl: string; admin: boolean; repos: Repo[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState("");
  const [webhook, setWebhook] = useState("");
  function update(path: string, method: string, body?: object) {
    start(async () => {
      setNotice("");
      try {
        const res = await fetch(`/v1/org/repos${path}`, { method, headers: { "Content-Type": "application/json", "X-CleanTake-Org": slug }, body: JSON.stringify(body) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Repository update failed.");
        setNotice(path === "/sync" ? `Synced ${data.total} repositories.` : `Saved ${data.repository.full_name}.`);
        if (path === "/connect") setWebhook(`${data.repository.full_name} · ${data.webhook_url}`);
        router.refresh();
      } catch (error) { setNotice(error instanceof Error ? error.message : "Repository update failed."); }
    });
  }
  return <main className="workpage">
    <header className="page-head"><h1>Repositories</h1>{admin && <div className="actions">
      <button onClick={() => update("/sync", "POST")} disabled={pending}>Sync from GitHub</button>
      <a className="button primary" href={installationUrl}>Connect on GitHub ↗</a>
    </div>}</header>
    <p className="subhead">The <a href="https://github.com/apps/cleantake-pr">PR renderer</a> needs repository access. Daily and Monday recaps cover merges in the previous 24 hours or 7 days. Empty periods are skipped.</p>
    <p className="muted">Enter a Slack channel ID (e.g. C0123456789) or leave it blank for the default. Invite the CleanTake bot to each channel.</p>
    {notice && <p className="notice" role="status">{notice}</p>}
    <section className="panel table-scroll"><table className="repositories"><caption className="sr-only">Connected repositories</caption>
      <thead><tr><th>Repository</th><th>Videos</th><th>Frequency</th><th>Time (UTC)</th><th>Slack</th><th>Slack channel ID</th>{admin && <th aria-label="Actions" />}</tr></thead>
      <tbody>{repos.map(repo => <RepositoryRow key={JSON.stringify([repo.id, repo.frequency, repo.time, repo.channel])}
        repo={repo} admin={admin} pending={pending} save={patch => update("", "PATCH", { repository: repo.id, ...patch })} />)}</tbody></table>
      {!repos.length && <p className="inset muted">No repositories connected.</p>}
    </section>
    {admin && <details className="panel inset"><summary>Register a repository webhook</summary>
      <p className="muted">Register the repository here, then add its webhook in GitHub.</p>
      <form className="inline-form" onSubmit={e => { e.preventDefault(); update("/connect", "POST", { repository: new FormData(e.currentTarget).get("repository") }); }}>
        <label>Repository<input required name="repository" placeholder={`${owner}/repo`} pattern="[A-Za-z0-9_.\-]+/[A-Za-z0-9_.\-]+" /></label>
        <button disabled={pending}>Register</button>
      </form>
      {webhook && <p className="notice">Add a GitHub webhook for pull request events with content type application/json. {webhook}</p>}
    </details>}
  </main>;
}
