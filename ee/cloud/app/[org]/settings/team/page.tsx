import { getSql } from "@/db/client.mjs";
import { requireWorkspace, type OrgParams } from "@/lib/workspace";

export default async function TeamPage({ params }: OrgParams) {
  const { org } = await params;
  const viewer = await requireWorkspace(org, "/settings/team");
  const members = await getSql()`SELECT u.id, u.name, m.role FROM memberships m JOIN users u ON u.id = m.user_id
    WHERE m.org_id = ${viewer.org_id} ORDER BY lower(u.name), u.id`;
  return <main className="workpage"><header className="page-head"><h1>Team members</h1></header>
    <p className="subhead">{members.length} {members.length === 1 ? "member" : "members"} in {viewer.org_name}</p>
    <section className="panel table-scroll"><table><thead><tr><th>Member</th><th>Role</th></tr></thead><tbody>
      {members.map(m => <tr key={m.id}><th scope="row"><span className="person"><span className="avatar">{m.name.slice(0, 1)}</span>{m.name}{m.id === viewer.user_id && <small>(you)</small>}</span></th><td className="role">{m.role}</td></tr>)}
    </tbody></table></section>
  </main>;
}
