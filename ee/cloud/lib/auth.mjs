import { createHash, randomBytes } from "node:crypto";
import { getSql } from "../db/client.mjs";

const ROLE_ORDER = { reviewer: 1, creator: 2, admin: 3 };

export const hashToken = (token) => createHash("sha256").update(String(token)).digest("hex");
export const newId = (prefix) => `${prefix}_${randomBytes(10).toString("hex")}`;
export const generateBearerToken = () => `ct_live_${randomBytes(24).toString("base64url")}`;
export const generateUserCode = () => {
  const raw = randomBytes(4).toString("hex").toUpperCase();
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
};

export function publicOrigin(request) {
  if (process.env.PUBLIC_ORIGIN) return process.env.PUBLIC_ORIGIN.replace(/\/+$/, "");
  if (request) {
    const url = new URL(request.url);
    return `${url.protocol}//${url.host}`;
  }
  return "http://127.0.0.1:5300";
}

export async function createSession(sql, { userId, orgId, client = "cli", ttlDays = 30 }) {
  const token = generateBearerToken();
  const tokenHash = hashToken(token);
  const id = newId("sess");
  const expiresAt = new Date(Date.now() + ttlDays * 86400 * 1000).toISOString();
  await sql`
    INSERT INTO sessions (id, token_hash, user_id, org_id, client, expires_at)
    VALUES (${id}, ${tokenHash}, ${userId}, ${orgId}, ${client}, ${expiresAt})
  `;
  return { id, token, expires_at: expiresAt };
}

export async function authenticateRequest(request, sql = getSql()) {
  const auth = request.headers.get("authorization") || "";
  let token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : null;
  if (!token) {
    const cookie = request.headers.get("cookie") || "";
    const match = cookie.match(/(?:^|;\s*)ct_session=([^;]+)/);
    if (match) token = decodeURIComponent(match[1]);
  }
  return authenticateToken(token, sql);
}

export async function authenticateToken(token, sql = getSql()) {
  if (!token) return null;
  const tokenHash = hashToken(token);
  const rows = await sql`
    SELECT s.id AS session_id, s.org_id, s.user_id, s.expires_at, s.revoked_at,
           u.email, u.name AS user_name, u.avatar_url,
           o.slug AS org_slug, o.name AS org_name, o.subscription_status,
           o.monthly_spend_cap_cents, o.slack_channel_id, o.slack_channel_name,
           m.role
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    JOIN orgs o ON o.id = s.org_id
    JOIN memberships m ON m.org_id = s.org_id AND m.user_id = s.user_id
    WHERE s.token_hash = ${tokenHash}
      AND s.revoked_at IS NULL
      AND s.expires_at > NOW()
    LIMIT 1
  `;
  return rows[0] || null;
}

/** Return the signed-in member `{ user_id, name, email, role }` of an org for a raw session token, or null. */
export async function orgMember(sql, rawToken, orgId) {
  if (!rawToken) return null;
  const [row] = await sql`
    SELECT u.id AS user_id, u.name, u.email, m.role
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    JOIN memberships m ON m.org_id = s.org_id AND m.user_id = s.user_id
    WHERE s.token_hash = ${hashToken(rawToken)} AND s.revoked_at IS NULL AND s.expires_at > NOW() AND s.org_id = ${orgId}
    LIMIT 1
  `;
  return row || null;
}

export async function requireAuth(request, { minRole = "reviewer", sql = getSql() } = {}) {
  const ctx = await authenticateRequest(request, sql);
  if (!ctx) {
    throw Object.assign(new Error("Unauthorized: sign in with CleanTake Cloud first."), { status: 401 });
  }
  const org = request.headers.get("x-cleantake-org");
  if (org && org !== ctx.org_slug) throw Object.assign(new Error("Your active organization has changed. Reload this page."), { status: 403 });
  if ((ROLE_ORDER[ctx.role] || 0) < (ROLE_ORDER[minRole] || 0)) {
    throw Object.assign(new Error(`Forbidden: requires ${minRole} role (current role: ${ctx.role}).`), { status: 403 });
  }
  return ctx;
}

export async function revokeSession(request, sql = getSql()) {
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : null;
  if (!token) return false;
  await sql`UPDATE sessions SET revoked_at = NOW() WHERE token_hash = ${hashToken(token)}`;
  return true;
}

export async function startDeviceFlow(sql, { client = "cleantake-cli", origin }) {
  const deviceCode = randomBytes(24).toString("base64url");
  const userCode = generateUserCode();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  await sql`
    INSERT INTO device_codes (device_code_hash, user_code, client, status, expires_at)
    VALUES (${hashToken(deviceCode)}, ${userCode}, ${client}, 'pending', ${expiresAt})
  `;
  return {
    device_code: deviceCode,
    user_code: userCode,
    verification_uri: `${origin}/activate`,
    verification_uri_complete: `${origin}/activate?code=${encodeURIComponent(userCode)}`,
    interval: 1,
    expires_in: 900,
  };
}

export async function approveDeviceCode(sql, { userCode, userId, orgId }) {
  const rows = await sql`
    SELECT device_code_hash, client, status, expires_at
    FROM device_codes
    WHERE user_code = ${userCode.trim().toUpperCase()}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) throw Object.assign(new Error("Invalid activation code."), { status: 404 });
  if (new Date(row.expires_at) <= new Date()) {
    await sql`UPDATE device_codes SET status = 'expired' WHERE device_code_hash = ${row.device_code_hash}`;
    throw Object.assign(new Error("Activation code expired."), { status: 410 });
  }
  if (row.status !== "pending") throw Object.assign(new Error(`Code is already ${row.status}.`), { status: 409 });

  const sess = await createSession(sql, { userId, orgId, client: row.client });
  await sql`
    UPDATE device_codes
    SET status = 'approved', user_id = ${userId}, org_id = ${orgId}, issued_token = ${sess.token}
    WHERE device_code_hash = ${row.device_code_hash}
  `;
  return { ok: true, user_code: userCode.trim().toUpperCase() };
}

export async function pollDeviceToken(sql, deviceCode) {
  const rows = await sql`
    SELECT d.device_code_hash, d.status, d.issued_token, d.expires_at,
           u.email, o.slug AS org_slug
    FROM device_codes d
    LEFT JOIN users u ON u.id = d.user_id
    LEFT JOIN orgs o ON o.id = d.org_id
    WHERE d.device_code_hash = ${hashToken(deviceCode)}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) throw Object.assign(new Error("Unknown device_code."), { status: 404 });
  if (new Date(row.expires_at) <= new Date() && row.status === "pending") {
    await sql`UPDATE device_codes SET status = 'expired' WHERE device_code_hash = ${row.device_code_hash}`;
    return { status: "expired" };
  }
  if (row.status === "approved" && row.issued_token) {
    const token = row.issued_token;
    await sql`UPDATE device_codes SET issued_token = NULL WHERE device_code_hash = ${row.device_code_hash}`;
    return {
      status: "approved",
      access_token: token,
      org: row.org_slug,
      user: row.email,
      expires_at: new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
    };
  }
  return { status: row.status };
}

export async function upsertOAuthUser(sql, { email, name, avatarUrl, githubId, githubLogin = null, googleId, defaultOrgSlug = "remotely-works" }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await sql`
    SELECT id FROM users
    WHERE email = ${normalizedEmail}
       OR (${githubId || null}::text IS NOT NULL AND github_id = ${githubId || null})
       OR (${googleId || null}::text IS NOT NULL AND google_id = ${googleId || null})
    LIMIT 1
  `;
  let userId;
  if (existing[0]) {
    userId = existing[0].id;
    await sql`
      UPDATE users
      SET name = COALESCE(${name || null}, name),
          avatar_url = COALESCE(${avatarUrl || null}, avatar_url),
          github_id = COALESCE(${githubId || null}, github_id),
          google_id = COALESCE(${googleId || null}, google_id),
          updated_at = NOW()
      WHERE id = ${userId}
    `;
  } else {
    userId = newId("usr");
    await sql`
      INSERT INTO users (id, email, name, avatar_url, github_id, google_id)
      VALUES (${userId}, ${normalizedEmail}, ${name || normalizedEmail.split("@")[0]}, ${avatarUrl || null}, ${githubId || null}, ${googleId || null})
    `;
  }

  const orgs = await sql`SELECT id FROM orgs WHERE slug = ${defaultOrgSlug} LIMIT 1`;
  const orgId = orgs[0]?.id;
  if (orgId) {
    const adminEmails = new Set(
      (process.env.ADMIN_EMAILS || "jan.carbonell@remotely.works,jcllobet@gmail.com,jcllobet@users.noreply.github.com,admin@remotely.works")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    );
    const adminLogins = new Set(
      (process.env.ADMIN_GITHUB_LOGINS || "jcllobet")
        .split(",")
        .map((l) => l.trim().toLowerCase())
        .filter(Boolean),
    );
    const isAdmin = adminEmails.has(normalizedEmail) || (githubLogin && adminLogins.has(String(githubLogin).toLowerCase()));
    const role = isAdmin ? "admin" : "creator";
    await sql`
      INSERT INTO memberships (org_id, user_id, role)
      VALUES (${orgId}, ${userId}, ${role})
      ON CONFLICT (org_id, user_id) DO UPDATE SET role = CASE WHEN ${role} = 'admin' THEN 'admin' ELSE memberships.role END
    `;
  }
  return { userId, orgId };
}
