"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type Repo = { id: string; name: string; mode: string; videos: boolean; slack: boolean };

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
    <p className="subhead">Choose which repositories track new PR videos and send Slack updates. Automatic generation also requires access through the <a href="https://github.com/apps/cleantake-pr">PR renderer</a>.</p>
    {notice && <p className="notice" role="status">{notice}</p>}
    <section className="panel table-scroll"><table><caption className="sr-only">Connected repositories</caption><thead><tr><th>Repository</th><th>Connection</th><th>Track PR videos</th><th>Slack</th></tr></thead>
      <tbody>{repos.map(repo => <tr key={repo.id}>
        <th scope="row">{repo.name}</th><td>{repo.mode === "github_app" ? "GitHub App" : "Webhook"}</td>
        {(["videos", "slack"] as const).map(field => <td key={field}><button className="toggle" role="switch" aria-checked={repo[field]}
          aria-label={`${field === "videos" ? "PR videos" : "Slack updates"} for ${repo.name}`}
          disabled={pending || !admin} onClick={() => update("", "PATCH", { repository: repo.id, [field === "videos" ? "pr_videos_enabled" : "slack_notifications_enabled"]: !repo[field] })}>
          {repo[field] ? "On" : "Off"}</button></td>)}
      </tr>)}</tbody></table>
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
