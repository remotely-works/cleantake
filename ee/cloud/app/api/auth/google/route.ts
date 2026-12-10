import { publicOrigin } from "@/lib/auth.mjs";

export async function GET(request: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return Response.json({ error: "GOOGLE_CLIENT_ID not configured" }, { status: 503 });
  const origin = publicOrigin(request);
  const next = new URL(request.url).searchParams.get("next") || "/remotely-works";
  const redirect = `${origin}/api/auth/google/callback`;
  const url = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirect)}&response_type=code&scope=openid%20email%20profile&state=${encodeURIComponent(next)}`;
  return Response.redirect(url, 302);
}
