"use server";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getSql } from "@/db/client.mjs";
import { upsertRepoBrand, updateOrgBrand } from "@/lib/brand.mjs";
import { requireWorkspace } from "@/lib/workspace";

export async function saveBrand(slug: string, repo: string, version: string, form: FormData) {
  const session = await requireWorkspace(slug, "/settings/branding");
  if (session.role !== "admin") return "Only organization admins can save branding.";
  const text = (key: string) => String(form.get(key) || "").trim();
  const files = [];
  for (const file of form.getAll("assets")) {
    if (typeof file === "string" || !file.name) continue;
    if (/[/\\]/.test(file.name) || [".", ".."].includes(file.name)) return "Choose a file with a valid name.";
    const bytes = Buffer.from(await file.arrayBuffer());
    files.push({ path: file.name, sha256: createHash("sha256").update(bytes).digest("hex"), content_base64: bytes.toString("base64") });
  }
  const sql = getSql();
  const result = await sql.begin(async tx => {
    if (repo) {
      const [row] = await tx`SELECT id FROM repositories WHERE org_id = ${session.org_id} AND id = ${repo} AND connection_mode <> 'none' FOR UPDATE`;
      if (!row) return "Repository is no longer connected.";
    } else {
      await tx`SELECT id FROM orgs WHERE id = ${session.org_id} FOR UPDATE`;
    }
    const [existing] = repo
      ? await tx`SELECT * FROM repo_brands WHERE repository_id = ${repo} FOR UPDATE`
      : await tx`SELECT * FROM org_brands WHERE org_id = ${session.org_id} FOR UPDATE`;
    if ((existing?.updated_at?.toISOString() || "") !== version) return "This brand changed. Reload the page before saving.";
    const tokens = new Map<string, unknown>(Object.entries(existing?.tokens_json || {}));
    for (const [field, value] of form.entries()) {
      if (!field.startsWith("token:") || typeof value !== "string") continue;
      const key = field.slice(6);
      if (value.trim()) tokens.set(key, value.trim());
      else tokens.delete(key);
    }
    const customKey = text("customKey"), customValue = text("customValue");
    if (Boolean(customKey) !== Boolean(customValue)) return "Enter both a name and a value for the new token.";
    if (customKey) {
      if (tokens.has(customKey)) return "That token already exists. Edit its field instead.";
      tokens.set(customKey, customValue);
    }
    const removed = new Set(form.getAll("removeAsset"));
    const assets = new Map<string, { path: string }>();
    for (const file of existing?.files_json || []) if (!removed.has(file.path)) assets.set(file.path, file);
    for (const file of files) assets.set(file.path, file);
    const patch = { name: text("name") || (repo ? null : "default"), theme_default: text("theme") || (repo ? null : "light"),
      tokens_json: Object.fromEntries(tokens), files_json: [...assets.values()] };
    if (repo) await upsertRepoBrand(tx, session.org_id, repo, patch);
    else await updateOrgBrand(tx, session.org_id, patch);
    return "";
  });
  if (!result) revalidatePath(`/${slug}/settings/branding`);
  return result;
}
