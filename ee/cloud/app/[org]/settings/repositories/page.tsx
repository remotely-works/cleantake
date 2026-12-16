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
  const owner = installation.github_org;
  const installationUrl = installation.github_installation_id
    ? `https://github.com/organizations/${encodeURIComponent(owner)}/settings/installations/${installation.github_installation_id}`
    : "https://github.com/apps/cleantake-cloud/installations/new";
  const admin = isAdmin(viewer.role);
  const sharedId = viewer.slack_channel_id || process.env.SLACK_DEFAULT_CHANNEL_ID;
  const sharedName = sharedId && viewer.slack_channel_name ? `#${viewer.slack_channel_name.replace(/^#/, "")}` : "";
  return <Repositories slug={org} owner={owner} installed={Boolean(installation.github_installation_id)}
    installationUrl={installationUrl} admin={admin} sharedName={sharedName}
    repos={rows.map(r => {
      const override = r.slack_channel_override;
      const channelName = override ? r.slack_channel_name_override || (override === sharedId ? sharedName : "") : sharedName;
      return {
        id: r.id, name: r.full_name, videos: r.pr_videos_enabled, slack: r.slack_notifications_enabled,
        frequency: r.video_frequency, channelName, customChannel: Boolean(override),
        channelId: admin ? override || viewer.slack_channel_id || "" : "",
        channelLabel: channelName || (override || sharedId ? "Channel name unavailable" : "Not connected"),
      };
    })} />;
}
