import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getSql } from "@/db/client.mjs";
import { orgMember } from "@/lib/auth.mjs";
import { isSharedPrVideo } from "@/lib/slack-player.mjs";
import { Wordmark } from "@/components/Wordmark";
import { CloudReview } from "@/components/CloudReview";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export const dynamic = "force-dynamic";

export default async function CloudReviewPage({ params }: { params: Promise<{ org: string; id: string }> }) {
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
  const comments = await sql`SELECT * FROM review_comments WHERE render_job_id = ${job.id} ORDER BY timestamp_seconds ASC, created_at ASC`;
  return <CloudReview orgSlug={slug} job={job as any} initialComments={comments as any[]} />;
}
