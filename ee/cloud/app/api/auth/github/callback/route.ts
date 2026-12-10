import { getSql } from "@/db/client.mjs";
import { createSession, publicOrigin, upsertOAuthUser } from "@/lib/auth.mjs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const installationId = url.searchParams.get("installation_id");
  const next = url.searchParams.get("state") || "/remotely-works";
  if (!code) return Response.json({ error: "Missing OAuth code" }, { status: 400 });

  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "cleantake-cloud" },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
    }),
  });
  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) {
    return Response.json({ error: tokenData.error_description || "GitHub OAuth exchange failed" }, { status: 401 });
  }

  const ghHeaders = {
    Authorization: `Bearer ${tokenData.access_token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "cleantake-cloud",
  };
  const userRes = await fetch("https://api.github.com/user", { headers: ghHeaders });
  const ghUser = await userRes.json();
  if (!userRes.ok || !ghUser?.id) {
    return Response.json({ error: "Could not read GitHub user profile" }, { status: 502 });
  }

  let email: string | null = ghUser.email || null;
  if (!email) {
    const emailsRes = await fetch("https://api.github.com/user/emails", { headers: ghHeaders });
    if (emailsRes.ok) {
      const emails = await emailsRes.json().catch(() => null);
      if (Array.isArray(emails)) {
        email = emails.find((e: { primary?: boolean; verified?: boolean; email?: string }) => e.primary && e.verified)?.email || emails[0]?.email || null;
      }
    }
  }
  if (!email) {
    email = `${ghUser.login}@users.noreply.github.com`;
  }

  const sql = getSql();
  const { userId, orgId } = await upsertOAuthUser(sql, {
    email,
    name: ghUser.name || ghUser.login,
    avatarUrl: ghUser.avatar_url,
    githubId: String(ghUser.id),
    githubLogin: ghUser.login,
    googleId: null,
  });

  if (installationId && /^\d+$/.test(installationId) && orgId) {
    const [org] = await sql`SELECT github_org FROM orgs WHERE id = ${orgId} LIMIT 1`;
    if (org?.github_org) {
      const { findOrgInstallationId } = await import("@/lib/github-app.mjs");
      const matched = await findOrgInstallationId(org.github_org).catch(() => null);
      if (matched) {
        await sql`UPDATE orgs SET github_installation_id = ${matched}, updated_at = NOW() WHERE id = ${orgId}`;
      }
    }
  }

  const sess = await createSession(sql, { userId, orgId, client: "web" });
  const target = next.startsWith("/") ? `${publicOrigin(request)}${next}` : `${publicOrigin(request)}/remotely-works`;
  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      "Set-Cookie": `ct_session=${encodeURIComponent(sess.token)}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${30 * 86400}`,
    },
  });
}
