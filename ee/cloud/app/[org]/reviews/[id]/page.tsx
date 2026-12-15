import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getSql } from "@/db/client.mjs";
import { orgMember } from "@/lib/auth.mjs";
import { isSharedPrVideo } from "@/lib/slack-player.mjs";
import { Wordmark } from "@/components/Wordmark";
import { CloudReview } from "@/components/CloudReview";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export const dynamic = "force-dynamic";

export default async function CloudReviewPage({ params, searchParams }: { params: Promise<{ org: string; id: string }>; searchParams: Promise<{ cut?: string }> }) {
  const { org: slug, id } = await params;
  const sql = getSql();
  const [org] = await sql`SELECT id, slug FROM orgs WHERE slug = ${slug} LIMIT 1`;
  if (!org) return <main style={{ padding: 48 }}><h1>Review not found</h1></main>;
  const member = await orgMember(sql, (await cookies()).get("ct_session")?.value, org.id);
  const [job] = await sql`
    SELECT j.*, o.slug AS org_slug, r.full_name AS repo_full_name
    FROM render_jobs j
    JOIN orgs o ON o.id = j.org_id
    LEFT JOIN repositories r ON r.id = j.repository_id
    WHERE o.slug = ${slug} AND j.id = ${id}
    LIMIT 1
  `;
  if (!job) notFound();
  if (!member) {
    const signIn = `/api/auth/github?next=${encodeURIComponent(`/${org.slug}/reviews/${id}`)}`;
    if (!isSharedPrVideo(job)) redirect(signIn);
    return <main className="shared-film">
      <header><span className="wordmark"><Wordmark /></span><a href={signIn}>Sign in to comment</a></header>
      <h1>{job.pr_title || `PR #${job.pr_number}`}</h1>
      <video controls playsInline preload="metadata" aria-label="PR update video"
        poster={job.thumbnail_storage_key ? `/v1/renders/${id}/thumbnail` : undefined} src={`/v1/renders/${id}/video`} />
    </main>;
  }
  const project = job.id.startsWith('cut_') && job.audit_json?.source === 'project';
  const versions = project ? await sql`
    SELECT id, audit_json->>'title' AS title, (audit_json->>'version')::int AS version
    FROM render_jobs WHERE batch_id = ${job.batch_id} AND org_id = ${org.id} AND audit_json->>'source' = 'project'
    ORDER BY version DESC` : [];
  const cuts = versions.map(row => ({ id: String(row.id), title: String(row.title), version: Number(row.version) }));
  const { cut } = await searchParams;
  const current = cuts.find(item => item.id === cut)?.id ?? cuts[0]?.id ?? job.id;
  const comments = await sql`SELECT id, author_name, timestamp_seconds, body FROM review_comments WHERE render_job_id = ${current} ORDER BY timestamp_seconds ASC, created_at ASC`;
  return <CloudReview key={current} orgSlug={slug} versions={cuts} canEdit={member.role !== 'reviewer'}
    job={{ id: current, status: job.status, title: job.pr_title || job.repo_full_name || 'Cloud render', number: job.pr_number,
      thumbnail: Boolean(job.thumbnail_storage_key), error: job.error, posted: Boolean(job.slack_message_ts) }}
    initialComments={comments.map(row => ({ id: row.id, author_name: row.author_name, timestamp_seconds: row.timestamp_seconds, body: row.body }))} />;
}
