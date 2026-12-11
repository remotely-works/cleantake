import { Sidebar } from "@/components/Sidebar";
import { workspaceSession, type OrgParams } from "@/lib/workspace";
import { getSql } from "@/db/client.mjs";
import "./workspace.css";

export default async function WorkspaceLayout({ params, children }: OrgParams & { children: React.ReactNode }) {
  const { org } = await params;
  const session = await workspaceSession();
  if (session?.org_slug !== org) return children;
  const workspaces = await getSql()`SELECT o.name, o.slug FROM memberships m JOIN orgs o ON o.id = m.org_id WHERE m.user_id = ${session.user_id} ORDER BY o.name, o.slug`;
  return (
    <div className="workspace">
      <Sidebar slug={org} name={session.org_name} viewer={session.user_name} role={session.role} workspaces={workspaces.map(({ name, slug }) => ({ name, slug }))} />
      <div className="workspace-content">{children}</div>
    </div>
  );
}
