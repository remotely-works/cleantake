import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { authenticateToken } from "./auth.mjs";

export const workspaceSession = cache(async () => {
  const token = (await cookies()).get("ct_session")?.value;
  return token ? authenticateToken(token) : null;
});

export async function requireWorkspace(slug: string, suffix = "") {
  const session = await workspaceSession();
  if (!session) redirect(`/api/auth/github?next=${encodeURIComponent(`/${slug}${suffix}`)}`);
  if (session.org_slug !== slug) notFound();
  return session;
}

export type OrgParams = { params: Promise<{ org: string }> };
