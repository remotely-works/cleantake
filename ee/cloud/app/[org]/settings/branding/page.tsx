import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdmin } from "@/lib/auth.mjs";
import { getSql } from "@/db/client.mjs";
import { brandFileFromRow, countBrandValues, inheritedBrandFile } from "@/lib/brand-file.mjs";
import { requireWorkspace, type OrgParams } from "@/lib/workspace";
import { RepositorySelect } from "@/components/RepositorySelect";
import { BrandEditor } from "@/components/BrandEditor";
import { saveBrand } from "./save";

export default async function BrandingPage({ params, searchParams }: OrgParams & { searchParams: Promise<{ repo?: string }> }) {
  const { org } = await params;
  const { repo = "" } = await searchParams;
  const viewer = await requireWorkspace(org, "/settings/branding" + (repo ? `?repo=${encodeURIComponent(repo)}` : ""));
  const sql = getSql();
  const [[base], rows] = await Promise.all([
    sql`SELECT name, theme_default, tokens_json, voice_json, cta_json, policy_json, updated_at,
               ARRAY(SELECT f->>'path' FROM jsonb_array_elements(files_json) f) AS paths FROM org_brands WHERE org_id = ${viewer.org_id}`,
    sql`SELECT r.id, r.full_name, b.name, b.theme_default, b.tokens_json, b.voice_json, b.cta_json, b.policy_json, b.updated_at,
               ARRAY(SELECT f->>'path' FROM jsonb_array_elements(b.files_json) f) AS paths
        FROM repositories r LEFT JOIN repo_brands b ON b.repository_id = r.id
        WHERE r.org_id = ${viewer.org_id} AND r.connection_mode <> 'none' ORDER BY r.full_name`,
  ]);
  const repos = rows.map(row => ({ id: row.id, name: row.full_name, label: row.full_name.split("/").pop(), file: brandFileFromRow(row), paths: row.paths || [], updated: row.updated_at }));
  const selected = repos.find(entry => entry.id === repo);
  if (repo && !selected) notFound();
  const orgFile = brandFileFromRow(base);
  const current = selected ? { file: selected.file, paths: selected.paths, updated: selected.updated } : { file: orgFile, paths: base?.paths || [], updated: base?.updated_at };
  const version = current.updated?.toISOString() ?? "";
  const overrides = (entry: typeof repos[number]) => countBrandValues(entry.file) + entry.paths.length;
  const customized = repos.filter(entry => overrides(entry) > 0 || entry.id === repo);
  const untouched = repos.filter(entry => !customized.includes(entry));
  const path = `/${org}/settings/branding`;
  return <main className="workpage"><header className="page-head"><h1>Branding</h1></header>
    <p className="subhead">One brand for {viewer.org_name}, kept as a single brand.json. A repository with its own style overrides only the values that differ and inherits the rest.</p>
    <nav className="scope-tabs" aria-label="Brand scope">
      <Link href={path} aria-current={repo ? undefined : "page"}><strong>{viewer.org_name}</strong><small>Organization brand</small></Link>
      {customized.map(entry => <Link key={entry.id} href={`${path}?repo=${encodeURIComponent(entry.id)}`} aria-current={entry.id === repo ? "page" : undefined}>
        <strong>{entry.label}</strong><small>{overrides(entry) === 1 ? "1 override" : overrides(entry) ? `${overrides(entry)} overrides` : "No overrides yet"}</small></Link>)}
      {untouched.length > 0 && <RepositorySelect label="Customize a repository" value=""
        options={[{ value: "", label: "Customize a repository…" }, ...untouched.map(entry => ({ value: entry.id, label: entry.name }))]} />}
    </nav>
    <BrandEditor key={repo} version={version} admin={isAdmin(viewer.role)} scope={selected ? selected.name : viewer.org_name} orgName={viewer.org_name}
      file={current.file} inherited={selected ? inheritedBrandFile(orgFile) : null} assets={current.paths} inheritedAssets={selected ? base?.paths || [] : []}
      save={saveBrand.bind(null, org, repo, version)} />
  </main>;
}
