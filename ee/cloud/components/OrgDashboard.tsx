"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

type RepoRow = {
  id: string;
  full_name: string;
  name: string;
  connection_mode?: "none" | "github_app" | "repo_webhook";
  pr_videos_enabled: boolean;
  storyboard_auto_update: boolean;
  slack_notifications_enabled: boolean;
  brand_override_name?: string | null;
  storyboard_id?: string | null;
  storyboard_version?: number | null;
  map_job_id?: string | null;
  map_status?: "queued" | "running" | "completed" | "failed" | null;
  map_error?: string | null;
};

const MAP_POLL_MS = 10000;

type Props = {
  org: { id: string; slug: string; name: string; githubOrg?: string; githubInstallationId?: string | null; slackChannelName: string; retentionDays: number };
  viewer?: { name: string; email: string; role: string } | null;
  initialRepos: RepoRow[];
  brand: { brand: { name: string; tokens: Record<string, string>; files: { path: string }[] }; voice: Record<string, string>; cta: Record<string, string> };
  usage: { subscription_status: string; seat_price_usd: number; seat_limit: number; monthly_spend_cap_cents: number; monthly_spent_cents: number; by_kind: { kind: string; calls: number; total_units: number; cost_cents: number }[] };
  renders: { id: string; repo_full_name?: string; pr_number?: number; pr_title?: string; status: string; duration_seconds?: number; slack_message_ts?: string }[];
};

export function OrgDashboard({ org, viewer, initialRepos, brand, usage, renders }: Props) {
  const [repos, setRepos] = useState(initialRepos);
  const [syncing, setSyncing] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [newRepo, setNewRepo] = useState(`${org.githubOrg || org.slug}/`);
  const [connecting, setConnecting] = useState(false);
  const [webhookInfo, setWebhookInfo] = useState<{ repo: string; url: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedRepo, setCopiedRepo] = useState<string | null>(null);
  const mappingActive = repos.some((r) => r.map_status === "queued" || r.map_status === "running");

  useEffect(() => {
    if (!mappingActive) return;
    const timer = setInterval(async () => {
      const res = await fetch("/v1/org/repos").catch(() => null);
      if (!res?.ok) return;
      const data = await res.json();
      if (Array.isArray(data.repositories)) setRepos(data.repositories);
    }, MAP_POLL_MS);
    return () => clearInterval(timer);
  }, [mappingActive]);

  function storyboardUrl(repo: RepoRow) {
    return `${window.location.origin}/${org.slug}/storyboards/${repo.storyboard_id}`;
  }

  async function copyStoryboardLink(repo: RepoRow) {
    await navigator.clipboard.writeText(storyboardUrl(repo));
    setCopiedRepo(repo.id);
    setTimeout(() => setCopiedRepo(null), 2000);
  }

  async function mapStoryboard(repo: RepoRow) {
    setNotice(null);
    setRepos((prev) => prev.map((r) => (r.id === repo.id ? { ...r, map_status: "queued", map_error: null } : r)));
    try {
      const res = await fetch("/v1/org/repos/map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository: repo.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign in to map a storyboard.");
      if (Array.isArray(data.repositories)) setRepos(data.repositories);
      setNotice(`Mapping ${repo.full_name} in the cloud. This usually takes 5–15 minutes; the link appears here when it is done.`);
    } catch (err) {
      setRepos((prev) => prev.map((r) => (r.id === repo.id ? { ...r, map_status: "failed", map_error: err instanceof Error ? err.message : "Mapping failed" } : r)));
      setNotice(err instanceof Error ? err.message : "Mapping failed");
    }
  }

  async function connectSingleRepo(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newRepo.trim();
    if (!trimmed || trimmed.endsWith("/")) {
      setNotice(`Enter a repository name in owner/repo format (for example: ${org.githubOrg || org.slug}/select-mage).`);
      return;
    }
    setConnecting(true);
    setNotice(null);
    setWebhookInfo(null);
    try {
      const res = await fetch("/v1/org/repos/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign in as org admin to connect a repository.");
      if (Array.isArray(data.repositories)) setRepos(data.repositories);
      setNewRepo(`${org.githubOrg || org.slug}/`);
      setWebhookInfo({ repo: data.repository.full_name, url: data.webhook_url });
      setNotice(`Connected ${data.repository.full_name} via Repo Webhook.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Connect failed");
    } finally {
      setConnecting(false);
    }
  }

  async function syncFromGithub() {
    setSyncing(true);
    setNotice(null);
    try {
      const res = await fetch("/v1/org/repos/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign in as org admin to sync repositories.");
      if (Array.isArray(data.repositories)) setRepos(data.repositories);
      setNotice(`Synced ${data.total} repositories from GitHub (${data.added?.length || 0} new, default off).`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  async function toggle(repo: RepoRow, field: "pr_videos_enabled" | "storyboard_auto_update" | "slack_notifications_enabled") {
    const nextVal = !repo[field];
    setRepos((prev) => prev.map((r) => (r.id === repo.id ? { ...r, [field]: nextVal } : r)));
    try {
      const res = await fetch("/v1/org/repos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository: repo.id, [field]: nextVal }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Sign in as org admin to update repository settings.");
      setNotice(`Updated ${repo.full_name}`);
      setTimeout(() => setNotice(null), 2000);
    } catch (err) {
      setRepos((prev) => prev.map((r) => (r.id === repo.id ? { ...r, [field]: !nextVal } : r)));
      setNotice(err instanceof Error ? err.message : "Update failed");
    }
  }

  const activeCount = repos.filter((r) => r.pr_videos_enabled).length;

  return (
    <main style={{ maxWidth: 1180, margin: "0 auto", padding: "28px 24px 64px", display: "flex", flexDirection: "column", gap: 20 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12, color: "#656461" }}>CLEANTAKE CLOUD · {org.slug}</div>
          <h1 style={{ margin: "4px 0 0", fontSize: 28, letterSpacing: "-0.025em" }}>{org.name}</h1>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={pillLight}>Slack: {org.slackChannelName}</span>
          <span style={pillPurple}>${usage.seat_price_usd}/mo · {usage.subscription_status}</span>
          {viewer ? (
            <span style={pillDark}>{viewer.name} ({viewer.role})</span>
          ) : (
            <a href="/api/auth/github" style={pillDark}>Sign in</a>
          )}
        </div>
      </header>

      {notice && <div style={{ padding: "10px 14px", borderRadius: 12, background: "#ffffff", border: "1px solid rgba(110,86,207,0.35)", fontSize: 13 }}>{notice}</div>}

      <section style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18 }}>Connected Repositories</h2>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "#656461" }}>
              {activeCount} of {repos.length} connected repositories active for automated PR videos. Only GitHub-approved repos appear here—repos awaiting org-owner approval show up automatically after approval when you click Sync.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" onClick={() => setConnectOpen((v) => !v)} style={{ ...pillLight, border: 0, cursor: "pointer", padding: "7px 14px", fontWeight: 500 }}>
              {connectOpen ? "Close" : "+ Connect repo"}
            </button>
            <button type="button" onClick={syncFromGithub} disabled={syncing} style={{ ...pillDark, border: 0, cursor: "pointer" }}>
              {syncing ? "Syncing…" : "Sync GitHub Repos"}
            </button>
          </div>
        </div>

        {connectOpen && (
          <div style={{ marginBottom: 16, padding: "14px 16px", borderRadius: 14, background: "#fbfbfa", border: "1px solid rgba(25,25,24,0.1)", display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div style={{ fontSize: 13 }}>
                <strong>Option A — GitHub App (Recommended):</strong> Add or request more repositories in GitHub, then click <strong>Sync GitHub Repos</strong>.
              </div>
              <a
                href={org.githubInstallationId ? `https://github.com/organizations/${org.githubOrg || org.slug}/settings/installations/${org.githubInstallationId}` : "https://github.com/apps/cleantake-cloud/installations/new"}
                target="_blank"
                rel="noreferrer"
                style={{ ...pillDark, padding: "6px 14px", fontSize: 12.5 }}
              >
                Manage repos on GitHub →
              </a>
            </div>
            <div style={{ borderTop: "1px solid rgba(25,25,24,0.08)", paddingTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div style={{ fontSize: 13 }}>
                <strong>Option B — Single Repo Webhook:</strong> Register any repo where you have repo admin (no org owner needed).
              </div>
              <form onSubmit={connectSingleRepo} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  value={newRepo}
                  onChange={(e) => setNewRepo(e.target.value)}
                  placeholder={`${org.githubOrg || org.slug}/repo-name`}
                  style={{ padding: "7px 12px", borderRadius: 999, border: "1px solid rgba(25,25,24,0.18)", fontSize: 13, width: 240, background: "#fff" }}
                />
                <button type="submit" disabled={connecting} style={{ ...pillDark, border: 0, cursor: "pointer", padding: "7px 14px", fontSize: 12.5 }}>
                  {connecting ? "Connecting…" : "Register webhook"}
                </button>
              </form>
            </div>
            {webhookInfo && (
              <div style={{ padding: "10px 12px", borderRadius: 10, background: "#ffffff", border: "1px solid rgba(110,86,207,0.3)", fontSize: 12.5, fontFamily: "ui-monospace, Menlo, monospace" }}>
                Add webhook in GitHub → <strong>{webhookInfo.repo}</strong> → Settings → Webhooks: URL <code>{webhookInfo.url}</code>, Content type <code>application/json</code>, Event <code>Pull requests</code>.
              </div>
            )}
          </div>
        )}
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "#656461", borderBottom: "1px solid rgba(25,25,24,0.1)" }}>
                <th style={th}>Repository</th>
                <th style={th}>Connection</th>
                <th style={th}>Brand</th>
                <th style={th}>PR Videos</th>
                <th style={th}>Auto Storyboard</th>
                <th style={th}>Slack ({org.slackChannelName})</th>
                <th style={th}>Storyboard</th>
              </tr>
            </thead>
            <tbody>
              {repos.map((repo) => (
                <tr key={repo.id} style={{ borderBottom: "1px solid rgba(25,25,24,0.08)" }}>
                  <td style={td}><strong>{repo.full_name}</strong></td>
                  <td style={td}>
                    <span style={repo.connection_mode === "github_app" ? pillGreen : repo.connection_mode === "repo_webhook" ? pillPurple : pillLight}>
                      {repo.connection_mode === "github_app" ? "GitHub App" : repo.connection_mode === "repo_webhook" ? "Repo Webhook" : "Not connected"}
                    </span>
                  </td>
                  <td style={td}>
                    <span style={repo.brand_override_name ? pillPurple : pillLight}>
                      {repo.brand_override_name ? `${repo.brand_override_name} (override)` : `${brand.brand.name} (org)`}
                    </span>
                  </td>
                  <td style={td}><button type="button" onClick={() => toggle(repo, "pr_videos_enabled")} style={toggleBtn(repo.pr_videos_enabled)}>{repo.pr_videos_enabled ? "On" : "Off"}</button></td>
                  <td style={td}><button type="button" onClick={() => toggle(repo, "storyboard_auto_update")} style={toggleBtn(repo.storyboard_auto_update)}>{repo.storyboard_auto_update ? "On" : "Off"}</button></td>
                  <td style={td}><button type="button" onClick={() => toggle(repo, "slack_notifications_enabled")} style={toggleBtn(repo.slack_notifications_enabled)}>{repo.slack_notifications_enabled ? "On" : "Off"}</button></td>
                  <td style={td}>
                    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                      {repo.storyboard_id && (
                        <>
                          <Link href={`/${org.slug}/storyboards/${repo.storyboard_id}`} style={{ color: "#6e56cf", fontWeight: 500, textDecoration: "none" }}>
                            v{repo.storyboard_version || 1} →
                          </Link>
                          <button type="button" onClick={() => copyStoryboardLink(repo)} style={linkBtn}>
                            {copiedRepo === repo.id ? "Copied" : "Copy link"}
                          </button>
                        </>
                      )}
                      {repo.map_status === "queued" || repo.map_status === "running" ? (
                        <span style={pillPurple}>Mapping…</span>
                      ) : repo.connection_mode === "github_app" ? (
                        <button type="button" onClick={() => mapStoryboard(repo)} style={repo.storyboard_id ? linkBtn : toggleBtn(true)}>
                          {repo.storyboard_id ? "Remap" : repo.map_status === "failed" ? "Retry map" : "Map storyboard"}
                        </button>
                      ) : !repo.storyboard_id ? (
                        <span style={{ color: "#a3a29d" }} title="Mapping reads the code through the GitHub App.">Needs GitHub App</span>
                      ) : null}
                      {repo.map_status === "failed" && repo.map_error && (
                        <span style={{ color: "#b4453a", fontSize: 12, maxWidth: 260 }} title={repo.map_error}>Failed: {repo.map_error.slice(0, 80)}</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <section style={cardStyle}>
          <h2 style={{ margin: "0 0 10px", fontSize: 18 }}>Org Brand Vault ({brand.brand.name})</h2>
          <p style={{ margin: "0 0 12px", fontSize: 13, color: "#656461" }}>Inherited by every repository unless overridden per repo.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
            {Object.entries(brand.brand.tokens || {}).map(([k, v]) => (
              <span key={k} style={pillLight}><strong>{k}:</strong> {String(v)}</span>
            ))}
          </div>
          <div style={{ fontSize: 13, color: "#656461" }}>
            Default voice: <strong>{brand.voice?.default || "sarah"}</strong> ({brand.voice?.model || "eleven_v3"}) · Files: {brand.brand.files.map((f) => f.path).join(", ")}
          </div>
        </section>

        <section style={cardStyle}>
          <h2 style={{ margin: "0 0 10px", fontSize: 18 }}>Usage &amp; Billing</h2>
          <p style={{ margin: "0 0 12px", fontSize: 13, color: "#656461" }}>
            Plan: <strong>${usage.seat_price_usd}/mo per seat</strong> (100% forever promo supported) · Spend this month: <strong>${(usage.monthly_spent_cents / 100).toFixed(2)}</strong> / ${(usage.monthly_spend_cap_cents / 100).toFixed(2)}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {usage.by_kind.length ? usage.by_kind.map((row) => (
              <div key={row.kind} style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <span>{row.kind} ({row.calls} calls)</span>
                <strong>${(row.cost_cents / 100).toFixed(2)}</strong>
              </div>
            )) : <span style={{ fontSize: 13, color: "#a3a29d" }}>No metered usage recorded this month yet.</span>}
          </div>
        </section>
      </div>

      <section style={cardStyle}>
        <h2 style={{ margin: "0 0 12px", fontSize: 18 }}>Recent Cloud Renders &amp; PR Videos</h2>
        {renders.length ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {renders.map((job) => (
              <div key={job.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderRadius: 12, background: "#fbfbfa", border: "1px solid rgba(25,25,24,0.08)" }}>
                <div>
                  <strong>{job.repo_full_name || org.slug}{job.pr_number ? ` #${job.pr_number}` : ""}</strong>
                  {job.pr_title && <span style={{ color: "#656461", marginLeft: 8 }}>{job.pr_title}</span>}
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={pillLight}>{job.status}</span>
                  {job.slack_message_ts && <span style={pillPurple}>Posted to Slack</span>}
                  <Link href={`/${org.slug}/reviews/${job.id}`} style={{ color: "#6e56cf", fontSize: 13, fontWeight: 500, textDecoration: "none" }}>Review →</Link>
                </div>
              </div>
            ))}
          </div>
        ) : <p style={{ margin: 0, fontSize: 13, color: "#a3a29d" }}>No cloud renders yet. Push a PR on an active repository or run <code>video_project.py render --cloud</code>.</p>}
      </section>
    </main>
  );
}

const cardStyle: React.CSSProperties = { background: "#ffffff", borderRadius: 20, border: "1px solid rgba(25,25,24,0.1)", padding: "20px 24px" };
const th: React.CSSProperties = { padding: "8px 10px", fontWeight: 500, fontSize: 12 };
const td: React.CSSProperties = { padding: "11px 10px" };
const pillLight: React.CSSProperties = { display: "inline-flex", padding: "4px 10px", borderRadius: 999, background: "#eeeeea", color: "#191918", fontSize: 12 };
const pillDark: React.CSSProperties = { display: "inline-flex", padding: "6px 14px", borderRadius: 999, background: "#191918", color: "#ffffff", textDecoration: "none", fontSize: 13, fontWeight: 500 };
const pillPurple: React.CSSProperties = { display: "inline-flex", padding: "4px 10px", borderRadius: 999, background: "rgba(110,86,207,0.12)", color: "#654cc4", fontSize: 12, fontWeight: 500 };
const pillGreen: React.CSSProperties = { display: "inline-flex", padding: "4px 10px", borderRadius: 999, background: "rgba(15,123,108,0.12)", color: "#0f7b6c", fontSize: 12, fontWeight: 500 };
const linkBtn: React.CSSProperties = { padding: 0, border: 0, background: "none", cursor: "pointer", color: "#656461", fontSize: 12, textDecoration: "underline" };
const toggleBtn = (on: boolean): React.CSSProperties => ({
  padding: "4px 12px", borderRadius: 999, border: 0, cursor: "pointer", fontSize: 12, fontWeight: 600,
  background: on ? "#191918" : "#eeeeea", color: on ? "#ffffff" : "#656461",
});
