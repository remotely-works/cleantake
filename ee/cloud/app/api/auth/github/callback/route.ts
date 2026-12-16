import { getSql } from "@/db/client.mjs";
import { createSession, publicOrigin, upsertOAuthUser } from "@/lib/auth.mjs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const installationId = url.searchParams.get("installation_id");
  const next = url.searchParams.get("state") || "/";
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

  const emailsRes = await fetch("https://api.github.com/user/emails", { headers: ghHeaders });
  const emails = emailsRes.ok ? await emailsRes.json() : [];
  const email = emails.find((entry: { primary: boolean; verified: boolean }) => entry.primary && entry.verified)?.email;
  if (!email) return Response.json({ error: "GitHub account needs a verified primary email" }, { status: 400 });

  const sql = getSql();
  const account = await upsertOAuthUser(sql, {
    email,
    name: ghUser.name || ghUser.login,
    avatarUrl: ghUser.avatar_url,
    githubId: String(ghUser.id),
    googleId: null,
  });
  if (!account) return Response.json({ error: "Sign in with the original provider for this email." }, { status: 409 });
  const { userId, orgId } = account;

  let repositoriesPage = "";
  if (installationId && /^\d+$/.test(installationId) && orgId) {
    const [org] = await sql`SELECT slug FROM orgs WHERE id = ${orgId} AND github_org IS NOT NULL`;
    if (org) {
      const { syncOrgFromGithub } = await import("@/lib/org-sync.mjs");
      repositoriesPage = `/${org.slug}/settings/repositories`;
      try {
        await syncOrgFromGithub(sql, orgId, { installationId });
      } catch {
        console.error("GitHub installation sync failed. Retry from Repositories.");
      }
    }
  }

  const sess = await createSession(sql, { userId, orgId, client: "web" });
  const target = publicOrigin(request) + (repositoriesPage || (next.startsWith("/") ? next : "/"));
  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      "Set-Cookie": `ct_session=${encodeURIComponent(sess.token)}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${30 * 86400}`,
    },
  });
}
