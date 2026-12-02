import { cookies } from "next/headers";
import { getSql } from "@/db/client.mjs";
import { hashToken } from "@/lib/auth.mjs";
import { resolveOrgConfig } from "@/lib/brand.mjs";
import { orgUsageSummary } from "@/lib/billing.mjs";
import { listOrgRepos } from "@/lib/repos.mjs";
import { OrgDashboard } from "@/components/OrgDashboard";

export const dynamic = "force-dynamic";

export default async function OrgPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const sql = getSql();
  const [org] = await sql`SELECT * FROM orgs WHERE slug = ${slug} LIMIT 1`;
  if (!org) {
    return (
      <main style={{ padding: 48 }}>
        <h1>Organization not found: {slug}</h1>
      </main>
    );
  }
  const cookieStore = await cookies();
  const rawToken = cookieStore.get("ct_session")?.value;
  let viewer: { name: string; email: string; role: string } | null = null;
  if (rawToken) {
    const [row] = await sql`
      SELECT u.name, u.email, m.role
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      JOIN memberships m ON m.org_id = s.org_id AND m.user_id = s.user_id
      WHERE s.token_hash = ${hashToken(rawToken)} AND s.revoked_at IS NULL AND s.expires_at > NOW() AND s.org_id = ${org.id}
      LIMIT 1
    `;
    if (row) viewer = { name: row.name, email: row.email, role: row.role };
  }
  const [repos, brand, usage, renders] = await Promise.all([
    listOrgRepos(sql, org.id),
    resolveOrgConfig(sql, org.id),
    orgUsageSummary(sql, org.id),
    sql`
      SELECT j.id, j.batch_id, j.status, j.pr_number, j.pr_title, j.duration_seconds, j.width, j.height, j.slack_message_ts, j.created_at, r.full_name AS repo_full_name
      FROM render_jobs j
      LEFT JOIN repositories r ON r.id = j.repository_id
      WHERE j.org_id = ${org.id}
      ORDER BY j.created_at DESC
      LIMIT 12
    `,
  ]);
  return (
    <OrgDashboard
      org={{
        id: org.id,
        slug: org.slug,
        name: org.name,
        githubOrg: org.github_org || org.slug,
        githubInstallationId: org.github_installation_id ? String(org.github_installation_id) : null,
        slackChannelName: org.slack_channel_name || "#video-pr-updates",
        retentionDays: org.retention_days,
      }}
      viewer={viewer}
      initialRepos={repos as any[]}
      brand={brand as any}
      usage={usage as any}
      renders={renders as any[]}
    />
  );
}
