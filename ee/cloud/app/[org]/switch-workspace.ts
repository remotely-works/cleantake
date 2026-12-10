"use server";

import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { getSql } from "@/db/client.mjs";
import { generateBearerToken, hashToken } from "@/lib/auth.mjs";

export async function switchWorkspace(form: FormData) {
  const jar = await cookies();
  const token = jar.get("ct_session")?.value;
  if (!token) redirect("/");
  const next = generateBearerToken();
  const [target] = await getSql()`
    UPDATE sessions s SET org_id = o.id, token_hash = ${hashToken(next)}
    FROM orgs o, memberships m, orgs current_org, memberships current_member
    WHERE s.token_hash = ${hashToken(token)} AND s.client = 'web' AND s.revoked_at IS NULL AND s.expires_at > NOW()
      AND s.org_id = current_org.id AND current_org.slug = ${String(form.get("from") ?? "")}
      AND current_member.org_id = s.org_id AND current_member.user_id = s.user_id
      AND m.user_id = s.user_id AND m.org_id = o.id AND o.slug = ${String(form.get("to") ?? "")}
    RETURNING o.slug, s.expires_at`;
  if (!target) notFound();
  jar.set("ct_session", next, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: new Date(target.expires_at) });
  redirect(`/${target.slug}`);
}
