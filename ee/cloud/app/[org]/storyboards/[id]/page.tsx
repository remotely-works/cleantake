import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSql } from "@/db/client.mjs";
import { orgMember } from "@/lib/auth.mjs";
import { getStoryboardWithVersions } from "@/lib/storyboards.mjs";
import { CloudStoryboard } from "@/components/CloudStoryboard";

export const dynamic = "force-dynamic";

export default async function CloudStoryboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string; id: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const { org: slug, id } = await params;
  const { version } = await searchParams;
  const sql = getSql();
  const [org] = await sql`SELECT id, slug, name FROM orgs WHERE slug = ${slug} LIMIT 1`;
  if (!org) return <main style={{ padding: 48 }}><h1>Organization not found</h1></main>;
  const member = await orgMember(sql, (await cookies()).get("ct_session")?.value, org.id);
  if (!member) {
    const next = `/${org.slug}/storyboards/${encodeURIComponent(id)}${version ? `?version=${encodeURIComponent(version)}` : ""}`;
    redirect(`/api/auth/github?next=${encodeURIComponent(next)}`);
  }
  const data = await getStoryboardWithVersions(sql, org.id, id, version || null);
  return <CloudStoryboard orgSlug={org.slug} data={data as any} />;
}
