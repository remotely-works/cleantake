import { getSql } from "@/db/client.mjs";
import { createSession, publicOrigin, upsertOAuthUser } from "@/lib/auth.mjs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("state") || "/";
  if (!code) return Response.json({ error: "Missing OAuth code" }, { status: 400 });

  const origin = publicOrigin(request);
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      redirect_uri: `${origin}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) return Response.json({ error: "Google OAuth exchange failed" }, { status: 401 });

  const infoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  const info = await infoRes.json();
  if (!infoRes.ok || !info.sub || !info.email || info.email_verified !== true) return Response.json({ error: "Google account has no verified email" }, { status: 400 });

  const sql = getSql();
  const account = await upsertOAuthUser(sql, {
    email: info.email,
    name: info.name,
    avatarUrl: info.picture,
    githubId: null,
    googleId: String(info.sub),
  });
  if (!account) return Response.json({ error: "Sign in with the original provider for this email." }, { status: 409 });
  const sess = await createSession(sql, { ...account, client: "web" });
  const target = next.startsWith("/") ? `${origin}${next}` : `${origin}/`;
  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      "Set-Cookie": `ct_session=${encodeURIComponent(sess.token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}`,
    },
  });
}
