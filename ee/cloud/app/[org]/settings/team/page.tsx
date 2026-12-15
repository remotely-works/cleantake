import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSql } from "@/db/client.mjs";
import { changeOwnership } from "@/lib/ownership.mjs";
import { requireWorkspace, type OrgParams } from "@/lib/workspace";

async function updateOwner(org: string, memberId: string, role: string) {
  "use server";
  const viewer = await requireWorkspace(org, "/settings/team");
  const changed = await changeOwnership(getSql(), viewer.org_id, viewer.user_id, memberId, role);
  revalidatePath(`/${org}/settings/team`);
  redirect(`/${org}/settings/team${changed ? "" : "?changed=false"}`);
}

export default async function TeamPage({ params, searchParams }: OrgParams & { searchParams: Promise<{ changed?: string }> }) {
  const { org } = await params;
  const viewer = await requireWorkspace(org, "/settings/team");
  const members = await getSql()`SELECT u.id, u.name, u.email, m.role FROM memberships m JOIN users u ON u.id = m.user_id
    WHERE m.org_id = ${viewer.org_id} ORDER BY m.role = 'owner' DESC, lower(u.name), u.id`;
  const canManage = viewer.role === "owner";
  const multipleOwners = members.filter(m => m.role === "owner").length > 1;
  return <main className="workpage"><header className="page-head"><h1>Team members</h1></header>
    <p className="subhead">{members.length} {members.length === 1 ? "member" : "members"} in {viewer.org_name}</p>
    {(await searchParams).changed === "false" && <p role="alert">Could not change ownership. Check the current roles. The team must keep at least one owner.</p>}
    <section className="panel table-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th>{canManage && <th>Ownership</th>}</tr></thead><tbody>
      {members.map(m => <tr key={m.id}>
        <th scope="row"><span className="person"><span className="avatar">{m.name.slice(0, 1)}</span>{m.name}{m.id === viewer.user_id && <small>(you)</small>}</span></th>
        <td>{m.email}</td><td className="role">{m.role}</td>
        {canManage && <td>{m.role === "owner" && !multipleOwners ? "Sole owner" : <details>
          <summary>{m.role === "owner" ? "Change to admin" : "Make owner"}</summary>
          <form action={updateOwner.bind(null, org, m.id, m.role)}>
            <p>{m.name} will {m.role === "owner" ? "lose ownership and remain an admin" : "be able to add and remove owners"}.</p>
            <button type="submit">Confirm change</button>
          </form>
        </details>}</td>}
      </tr>)}
    </tbody></table></section>
  </main>;
}
