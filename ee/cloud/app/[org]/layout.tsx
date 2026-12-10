import { Sidebar } from "@/components/Sidebar";
import { workspaceSession, type OrgParams } from "@/lib/workspace";
import "./workspace.css";

export default async function WorkspaceLayout({ params, children }: OrgParams & { children: React.ReactNode }) {
  const { org } = await params;
  const session = await workspaceSession();
  if (session?.org_slug !== org) return children;
  return (
    <div className="workspace">
      <Sidebar slug={org} name={session.org_name} viewer={session.user_name} role={session.role} />
      <div className="workspace-content">{children}</div>
    </div>
  );
}
