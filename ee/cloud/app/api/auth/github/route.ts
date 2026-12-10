import { publicOrigin } from "@/lib/auth.mjs";

export async function GET(request: Request) {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) return Response.json({ error: "GITHUB_CLIENT_ID not configured" }, { status: 503 });
  const origin = publicOrigin(request);
  const next = new URL(request.url).searchParams.get("next") || "/remotely-works";
  const redirect = `${origin}/api/auth/github/callback`;
  const url = `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirect)}&scope=read:user%20user:email&state=${encodeURIComponent(next)}`;
  return Response.redirect(url, 302);
}
