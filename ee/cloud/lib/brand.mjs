import { getSql } from "../db/client.mjs";
import { newId } from "./auth.mjs";
import { inheritedBrandFile } from "./brand-file.mjs";

/**
 * Resolve effective brand configuration for an org and optional repository.
 * Repo-level tokens, voice, CTA, policy, and files cleanly override org-level defaults
 * while inheriting every unspecified org field (such as shared Remotely fonts and footer).
 */
export function mergeBrand(orgBrand, repoBrand = null, { repository = Boolean(repoBrand) } = {}) {
  const base = orgBrand || {};
  const over = repoBrand || {};
  const baseTokens = repository ? inheritedBrandFile({ tokens: base.tokens_json || {} }).tokens || {} : base.tokens_json || {};
  const fileMap = new Map();
  for (const f of Array.isArray(base.files_json) ? base.files_json : []) {
    if (f?.path) fileMap.set(f.path, { ...f, source: "org" });
  }
  for (const f of Array.isArray(over.files_json) ? over.files_json : []) {
    if (f?.path) fileMap.set(f.path, { ...f, source: "repo" });
  }
  return {
    name: over.name || base.name || "default",
    inheritedFrom: over.name && base.name ? base.name : null,
    theme: over.theme_default || base.theme_default || "light",
    tokens: { ...baseTokens, ...(over.tokens_json || {}) },
    voice: { ...(base.voice_json || {}), ...(over.voice_json || {}) },
    cta: { ...(base.cta_json || {}), ...(over.cta_json || {}) },
    policy: { ...(base.policy_json || {}), ...(over.policy_json || {}) },
    files: [...fileMap.values()],
  };
}

export async function resolveOrgConfig(sql, orgId, repoFullName = null) {
  const [org] = await sql`SELECT id, slug, name, slack_channel_name, monthly_spend_cap_cents, retention_days FROM orgs WHERE id = ${orgId} LIMIT 1`;
  if (!org) throw Object.assign(new Error("Organization not found."), { status: 404 });

  const [orgBrand] = await sql`SELECT * FROM org_brands WHERE org_id = ${orgId} LIMIT 1`;
  let repoBrand = null;
  let repoRecord = null;
  if (repoFullName) {
    const [repo] = await sql`
      SELECT * FROM repositories
      WHERE org_id = ${orgId} AND (full_name = ${repoFullName} OR name = ${repoFullName})
      LIMIT 1
    `;
    if (repo) {
      repoRecord = repo;
      const [rb] = await sql`SELECT * FROM repo_brands WHERE repository_id = ${repo.id} LIMIT 1`;
      repoBrand = rb || null;
    }
  }

  const merged = mergeBrand(orgBrand, repoBrand, { repository: Boolean(repoRecord) });
  return {
    org: org.slug,
    orgName: org.name,
    repo: repoRecord ? repoRecord.full_name : null,
    defaults: { theme: merged.theme, tokens: merged.tokens },
    voice: merged.voice,
    cta: merged.cta,
    policy: merged.policy,
    brand: {
      name: merged.name,
      inheritedFrom: merged.inheritedFrom,
      tokens: merged.tokens,
      files: merged.files,
    },
  };
}

export async function updateOrgBrand(sql, orgId, patch) {
  const [existing] = await sql`SELECT * FROM org_brands WHERE org_id = ${orgId} LIMIT 1`;
  const id = existing?.id || newId("brand");
  const name = patch.name ?? existing?.name ?? "org-brand";
  const theme = patch.theme_default ?? existing?.theme_default ?? "light";
  const tokens = patch.tokens_json !== undefined ? patch.tokens_json : (existing?.tokens_json || {});
  const voice = patch.voice_json !== undefined ? patch.voice_json : (existing?.voice_json || {});
  const cta = patch.cta_json !== undefined ? patch.cta_json : (existing?.cta_json || {});
  const policy = patch.policy_json !== undefined ? patch.policy_json : (existing?.policy_json || {});
  const files = patch.files_json !== undefined ? patch.files_json : (existing?.files_json || []);

  const [saved] = await sql`
    INSERT INTO org_brands (id, org_id, name, theme_default, tokens_json, voice_json, cta_json, policy_json, files_json, updated_at)
    VALUES (${id}, ${orgId}, ${name}, ${theme}, ${sql.json(tokens)}, ${sql.json(voice)}, ${sql.json(cta)}, ${sql.json(policy)}, ${sql.json(files)}, NOW())
    ON CONFLICT (org_id) DO UPDATE SET
      name = EXCLUDED.name,
      theme_default = EXCLUDED.theme_default,
      tokens_json = EXCLUDED.tokens_json,
      voice_json = EXCLUDED.voice_json,
      cta_json = EXCLUDED.cta_json,
      policy_json = EXCLUDED.policy_json,
      files_json = EXCLUDED.files_json,
      updated_at = NOW()
    RETURNING *
  `;
  return saved;
}

export async function upsertRepoBrand(sql, orgId, repoIdOrFullName, patch) {
  const [repo] = await sql`
    SELECT id, full_name FROM repositories
    WHERE org_id = ${orgId} AND (id = ${repoIdOrFullName} OR full_name = ${repoIdOrFullName})
    LIMIT 1
  `;
  if (!repo) throw Object.assign(new Error("Repository not found in this organization."), { status: 404 });

  const [existing] = await sql`SELECT * FROM repo_brands WHERE repository_id = ${repo.id} LIMIT 1`;
  const id = existing?.id || newId("rbrand");
  const name = patch.name !== undefined ? patch.name : (existing?.name ?? null);
  const theme = patch.theme_default !== undefined ? patch.theme_default : (existing?.theme_default ?? null);
  const tokens = patch.tokens_json !== undefined ? patch.tokens_json : (existing?.tokens_json || {});
  const voice = patch.voice_json !== undefined ? patch.voice_json : (existing?.voice_json || {});
  const cta = patch.cta_json !== undefined ? patch.cta_json : (existing?.cta_json || {});
  const policy = patch.policy_json !== undefined ? patch.policy_json : (existing?.policy_json || {});
  const files = patch.files_json !== undefined ? patch.files_json : (existing?.files_json || []);

  const [saved] = await sql`
    INSERT INTO repo_brands (id, repository_id, name, theme_default, tokens_json, voice_json, cta_json, policy_json, files_json, updated_at)
    VALUES (${id}, ${repo.id}, ${name}, ${theme}, ${sql.json(tokens)}, ${sql.json(voice)}, ${sql.json(cta)}, ${sql.json(policy)}, ${sql.json(files)}, NOW())
    ON CONFLICT (repository_id) DO UPDATE SET
      name = EXCLUDED.name,
      theme_default = EXCLUDED.theme_default,
      tokens_json = EXCLUDED.tokens_json,
      voice_json = EXCLUDED.voice_json,
      cta_json = EXCLUDED.cta_json,
      policy_json = EXCLUDED.policy_json,
      files_json = EXCLUDED.files_json,
      updated_at = NOW()
    RETURNING *
  `;
  return saved;
}
