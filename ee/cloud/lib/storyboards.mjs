import path from "node:path";
import { newId } from "./auth.mjs";
import { getObject, putObject, sha256Hex } from "./storage.mjs";

const slugify = (val) => String(val || "storyboard").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64) || "storyboard";

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function diffScreens(previousScreens, nextScreens) {
  const prevMap = new Map((previousScreens || []).map((s) => [s.id, s]));
  const nextMap = new Map((nextScreens || []).map((s) => [s.id, s]));
  const added = [], updated = [], removed = [], unchanged = [];
  for (const [id, next] of nextMap.entries()) {
    const prev = prevMap.get(id);
    if (!prev) added.push(id);
    else if (prev.sha256 !== next.sha256 || prev.flow !== next.flow || canonical(prev.anchors || {}) !== canonical(next.anchors || {})) updated.push(id);
    else unchanged.push(id);
  }
  for (const id of prevMap.keys()) if (!nextMap.has(id)) removed.push(id);
  return { added, updated, removed, unchanged };
}

const CONTENT_TYPES = { ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png" };

/**
 * Store one storyboard capture in object storage, deduplicated per org by SHA-256.
 *
 * Returns `{ sha256, storageKey, contentType }`.
 */
export async function storeStoryboardBlob(sql, orgId, raw, filename) {
  const hash = sha256Hex(raw);
  const ext = CONTENT_TYPES[path.extname(filename).toLowerCase()] ? path.extname(filename).toLowerCase() : ".png";
  const contentType = CONTENT_TYPES[ext];
  const storageKey = `orgs/${orgId}/blobs/${hash.slice(0, 2)}/${hash}${ext}`;
  const [existing] = await sql`SELECT storage_key FROM storyboard_blobs WHERE org_id = ${orgId} AND sha256 = ${hash} LIMIT 1`;
  if (existing) return { sha256: hash, storageKey: existing.storage_key, contentType };
  await putObject(storageKey, raw, contentType);
  await sql`
    INSERT INTO storyboard_blobs (org_id, sha256, content_type, byte_size, storage_key)
    VALUES (${orgId}, ${hash}, ${contentType}, ${raw.length}, ${storageKey})
    ON CONFLICT (org_id, sha256) DO NOTHING
  `;
  return { sha256: hash, storageKey, contentType };
}

/**
 * Store a new immutable version of a repository or ad-hoc storyboard.
 * Unchanged capture images are deduplicated in `storyboard_blobs` by `(org_id, sha256)`.
 */
export async function pushStoryboardVersion(sql, ctx, { manifest, captures, repositoryFullName = null, commitSha = null, prNumber = null, origin }) {
  if (!manifest || !Array.isArray(manifest.screens) || !manifest.screens.length) {
    throw Object.assign(new Error("Storyboard manifest must include at least one screen."), { status: 400 });
  }
  const repoName = repositoryFullName || manifest.repository || null;
  let repositoryId = null;
  if (repoName) {
    const [repo] = await sql`
      SELECT id FROM repositories
      WHERE org_id = ${ctx.org_id} AND (full_name = ${repoName} OR name = ${repoName})
      LIMIT 1
    `;
    repositoryId = repo?.id || null;
  }

  const slug = slugify(repoName ? repoName.split("/").pop() : manifest.app);
  const [existing] = await sql`
    SELECT * FROM storyboards WHERE org_id = ${ctx.org_id} AND slug = ${slug} LIMIT 1
  `;

  let storyboardId = existing?.id;
  let prevVersion = null;
  if (!storyboardId) {
    storyboardId = newId("sb");
    await sql`
      INSERT INTO storyboards (id, org_id, repository_id, slug, app_name, platform, latest_version_number)
      VALUES (${storyboardId}, ${ctx.org_id}, ${repositoryId}, ${slug}, ${manifest.app || slug}, ${manifest.platform || "Web"}, 0)
    `;
  } else {
    const [latest] = await sql`
      SELECT * FROM storyboard_versions
      WHERE storyboard_id = ${storyboardId}
      ORDER BY version_number DESC
      LIMIT 1
    `;
    prevVersion = latest || null;
  }

  const captureById = new Map((captures || []).map((c) => [c.id, c]));
  const storedScreens = [];
  for (const screen of manifest.screens) {
    const cap = captureById.get(screen.id);
    let blob;
    if (cap?.content_base64) {
      const raw = Buffer.from(cap.content_base64, "base64");
      if (cap.sha256 && cap.sha256 !== sha256Hex(raw)) {
        throw Object.assign(new Error(`SHA-256 mismatch on screen ${screen.id}.`), { status: 400 });
      }
      blob = await storeStoryboardBlob(sql, ctx.org_id, raw, cap.filename || `${screen.id}.png`);
    } else if (cap?.sha256) {
      const [stored] = await sql`
        SELECT sha256, storage_key FROM storyboard_blobs WHERE org_id = ${ctx.org_id} AND sha256 = ${cap.sha256} LIMIT 1
      `;
      if (!stored) throw Object.assign(new Error(`Capture blob ${cap.sha256} for screen ${screen.id} was never uploaded.`), { status: 400 });
      blob = { sha256: stored.sha256, storageKey: stored.storage_key };
    } else {
      throw Object.assign(new Error(`Missing capture payload for screen ${screen.id}.`), { status: 400 });
    }
    const filename = path.basename(cap.filename || `${screen.id}.png`);
    const hash = blob.sha256;
    const storageKey = blob.storageKey;

    storedScreens.push({
      id: screen.id,
      title: screen.title || screen.id,
      flow: screen.flow || "",
      route: screen.route || "",
      release: screen.release || "",
      components: screen.components || screen.iosComponents || [],
      file: filename,
      sha256: hash,
      storage_key: storageKey,
      ...(cap.anchors || screen.anchors ? { anchors: cap.anchors || screen.anchors } : {}),
      ...(cap.source_sha256 ? { source_sha256: cap.source_sha256 } : {}),
    });
  }

  const nextVersionNumber = (prevVersion?.version_number || 0) + 1;
  const versionId = newId("sbv");
  const diffSummary = diffScreens(prevVersion?.screens_json || [], storedScreens);

  // Preserve previous reviewer exclusions for unchanged screens while auto-including newly added screens
  let selectedIds = storedScreens.map((s) => s.id);
  if (prevVersion && Array.isArray(prevVersion.selected_ids_json)) {
    const prevSelected = new Set(prevVersion.selected_ids_json);
    const prevAll = new Set((prevVersion.screens_json || []).map((s) => s.id));
    selectedIds = storedScreens.filter((s) => !prevAll.has(s.id) || prevSelected.has(s.id)).map((s) => s.id);
  }

  await sql`
    INSERT INTO storyboard_versions (
      id, storyboard_id, version_number, parent_version_id, commit_sha, pr_number,
      manifest_json, screens_json, selected_ids_json, diff_summary_json, created_by
    ) VALUES (
      ${versionId}, ${storyboardId}, ${nextVersionNumber}, ${prevVersion?.id || null},
      ${commitSha || null}, ${prNumber || null}, ${sql.json(manifest)}, ${sql.json(storedScreens)},
      ${sql.json(selectedIds)}, ${sql.json(diffSummary)}, ${ctx.user_id || null}
    )
  `;
  await sql`
    UPDATE storyboards
    SET latest_version_number = ${nextVersionNumber},
        app_name = ${manifest.app || slug},
        platform = ${manifest.platform || "Web"},
        repository_id = COALESCE(${repositoryId}, repository_id),
        updated_at = NOW()
    WHERE id = ${storyboardId}
  `;

  return {
    id: storyboardId,
    slug,
    version_id: versionId,
    version_number: nextVersionNumber,
    diff_summary: diffSummary,
    url: `${origin}/${ctx.org_slug}/storyboards/${storyboardId}`,
    pull_url: `${origin}/v1/storyboards/${storyboardId}/pull`,
  };
}

export async function getStoryboardWithVersions(sql, orgId, storyboardId, versionNumber = null) {
  const [sb] = await sql`
    SELECT s.*, r.full_name AS repo_full_name
    FROM storyboards s
    LEFT JOIN repositories r ON r.id = s.repository_id
    WHERE s.org_id = ${orgId} AND (s.id = ${storyboardId} OR s.slug = ${storyboardId})
    LIMIT 1
  `;
  if (!sb) throw Object.assign(new Error("Storyboard not found."), { status: 404 });

  const versions = await sql`
    SELECT id, version_number, parent_version_id, commit_sha, pr_number, diff_summary_json, created_at
    FROM storyboard_versions
    WHERE storyboard_id = ${sb.id}
    ORDER BY version_number DESC
  `;
  const targetNum = versionNumber ? Number(versionNumber) : sb.latest_version_number;
  const [active] = await sql`
    SELECT * FROM storyboard_versions
    WHERE storyboard_id = ${sb.id} AND version_number = ${targetNum}
    LIMIT 1
  `;
  if (!active) throw Object.assign(new Error(`Storyboard version v${targetNum} not found.`), { status: 404 });

  const comments = await sql`
    SELECT * FROM storyboard_comments
    WHERE storyboard_id = ${sb.id} AND version_id = ${active.id}
    ORDER BY created_at ASC
  `;
  return { storyboard: sb, version: active, versions, comments };
}

export async function pullStoryboardVersion(sql, orgId, storyboardId, { versionNumber = null } = {}) {
  const { storyboard, version } = await getStoryboardWithVersions(sql, orgId, storyboardId, versionNumber);
  const selectedIds = Array.isArray(version.selected_ids_json) ? version.selected_ids_json : [];
  const screens = [];
  for (const s of version.screens_json || []) {
    const bytes = await getObject(s.storage_key);
    screens.push({
      id: s.id,
      title: s.title,
      flow: s.flow || "",
      file: s.file,
      sha256: s.sha256,
      content_base64: bytes.toString("base64"),
      ...(s.anchors ? { anchors: s.anchors } : {}),
    });
  }
  return {
    storyboardId: storyboard.id,
    versionNumber: version.version_number,
    selectedIds,
    screens,
  };
}

export async function updateStoryboardSelection(sql, orgId, storyboardId, { versionNumber = null, selectedIds }) {
  if (!Array.isArray(selectedIds)) throw Object.assign(new Error("selectedIds must be an array."), { status: 400 });
  const { version } = await getStoryboardWithVersions(sql, orgId, storyboardId, versionNumber);
  const valid = new Set((version.screens_json || []).map((s) => s.id));
  const cleaned = [...new Set(selectedIds.filter((id) => valid.has(id)))];
  await sql`
    UPDATE storyboard_versions SET selected_ids_json = ${sql.json(cleaned)} WHERE id = ${version.id}
  `;
  return { version_id: version.id, version_number: version.version_number, selectedIds: cleaned };
}

export async function addStoryboardComment(sql, ctx, storyboardId, { versionId, screenId, body, x = null, y = null }) {
  const cleanBody = String(body || "").trim();
  if (!cleanBody) throw Object.assign(new Error("Comment body is required."), { status: 400 });
  const id = newId("sbc");
  const [row] = await sql`
    INSERT INTO storyboard_comments (id, storyboard_id, version_id, screen_id, author_user_id, author_name, body, x, y)
    VALUES (${id}, ${storyboardId}, ${versionId}, ${screenId}, ${ctx.user_id || null}, ${ctx.user_name || ctx.email || "Reviewer"}, ${cleanBody}, ${x}, ${y})
    RETURNING *
  `;
  return row;
}
