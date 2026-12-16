import { isAdmin } from "@/lib/auth.mjs";
import { getSql } from "@/db/client.mjs";
import { listOrgRepos } from "@/lib/repos.mjs";
import { requireWorkspace, type OrgParams } from "@/lib/workspace";
import { Repositories } from "@/components/Repositories";

export default async function RepositoriesPage({ params }: OrgParams) {
  const { org } = await params;
  const viewer = await requireWorkspace(org, "/settings/repositories");
  const sql = getSql();
  const [[installation], rows] = await Promise.all([
    sql`SELECT github_org, github_installation_id FROM orgs WHERE id = ${viewer.org_id}`,
    listOrgRepos(sql, viewer.org_id),
  ]);
  const owner = installation.github_org || org;
  const installationUrl = installation.github_installation_id
    ? `https://github.com/organizations/${owner}/settings/installations/${installation.github_installation_id}`
    : "https://github.com/apps/cleantake-cloud/installations/new";
  return <Repositories slug={org} owner={owner} installationUrl={installationUrl} admin={isAdmin(viewer.role)}
    repos={rows.map(r => ({
      id: r.id, name: r.full_name, mode: r.connection_mode, videos: r.pr_videos_enabled, slack: r.slack_notifications_enabled,
      frequency: r.video_frequency, time: r.video_time_utc, channel: r.slack_channel_override ?? "",
    }))} />;
}
