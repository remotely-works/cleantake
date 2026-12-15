export async function changeOwnership(sql, orgId, actorId, memberId, expectedRole) {
  return sql.begin(async (tx) => {
    const members = await tx`
      SELECT user_id, role FROM memberships
      WHERE org_id = ${orgId} ORDER BY user_id FOR UPDATE
    `;
    const owners = members.filter((member) => member.role === "owner");
    if (!owners.some((owner) => owner.user_id === actorId)) return false;
    const target = members.find((member) => member.user_id === memberId);
    if (!target || target.role !== expectedRole) return false;
    if (target.role === "owner" && owners.length === 1) return false;
    const role = target.role === "owner" ? "admin" : "owner";
    await tx`UPDATE memberships SET role = ${role} WHERE org_id = ${orgId} AND user_id = ${memberId}`;
    return true;
  });
}
