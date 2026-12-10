import { notFound } from "next/navigation";
import { getSql } from "@/db/client.mjs";
import { requireWorkspace, type OrgParams } from "@/lib/workspace";
import { RepositorySelect } from "@/components/RepositorySelect";
import { BrandEditor } from "@/components/BrandEditor";
import { saveBrand } from "./save";

export default async function BrandingPage({ params, searchParams }: OrgParams & { searchParams: Promise<{ repo?: string }> }) {
  const { org } = await params;
  const { repo = "" } = await searchParams;
  const viewer = await requireWorkspace(org, "/settings/branding" + (repo ? `?repo=${encodeURIComponent(repo)}` : ""));
  const sql = getSql();
  const [repos, [base], [override]] = await Promise.all([
    sql`SELECT id, full_name FROM repositories WHERE org_id = ${viewer.org_id} AND connection_mode <> 'none' ORDER BY full_name`,
    sql`SELECT name, theme_default, tokens_json, voice_json->>'default' AS voice, updated_at,
               ARRAY(SELECT f->>'path' FROM jsonb_array_elements(files_json) f) AS paths FROM org_brands WHERE org_id = ${viewer.org_id}`,
    repo ? sql`SELECT b.name, b.theme_default, b.tokens_json, b.voice_json->>'default' AS voice, b.updated_at,
               ARRAY(SELECT f->>'path' FROM jsonb_array_elements(b.files_json) f) AS paths
               FROM repo_brands b JOIN repositories r ON r.id = b.repository_id WHERE r.org_id = ${viewer.org_id} AND r.id = ${repo}` : [],
  ]);
  if (repo && !repos.some(r => r.id === repo)) notFound();
  const current = repo ? override : base;
  const version = current?.updated_at?.toISOString() ?? "";
  return <main className="workpage"><header className="page-head"><h1>Branding</h1></header>
    <p className="subhead">Set shared brand defaults or customize a single repository. A repository inherits any fields you leave blank.</p>
    <div className="scope-picker"><RepositorySelect label="Brand scope" value={repo} options={[{ value: "", label: viewer.org_name + " · Organization" }, ...repos.map(r => ({ value: r.id, label: r.full_name }))]} /></div>
    <BrandEditor key={repo} version={version} admin={viewer.role === "admin"} isRepo={Boolean(repo)} title={repo ? repos.find(r => r.id === repo).full_name : viewer.org_name}
      brand={{ name: current?.name, theme: current?.theme_default, tokens: current?.tokens_json || {}, files: current?.paths || [] }}
      inherited={repo ? { name: base?.name || "default", theme: base?.theme_default || "light", tokens: base?.tokens_json || {}, files: base?.paths || [] } : undefined}
      voice={current?.voice || base?.voice} save={saveBrand.bind(null, org, repo, version)} />
  </main>;
}
