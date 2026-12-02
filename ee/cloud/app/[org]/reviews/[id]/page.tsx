import { getSql } from "@/db/client.mjs";
import { CloudReview } from "@/components/CloudReview";

export const dynamic = "force-dynamic";

export default async function CloudReviewPage({ params }: { params: Promise<{ org: string; id: string }> }) {
  const { org: slug, id } = await params;
  const sql = getSql();
  const [job] = await sql`
    SELECT j.*, o.slug AS org_slug, r.full_name AS repo_full_name
    FROM render_jobs j
    JOIN orgs o ON o.id = j.org_id
    LEFT JOIN repositories r ON r.id = j.repository_id
    WHERE o.slug = ${slug} AND j.id = ${id}
    LIMIT 1
  `;
  if (!job) return <main style={{ padding: 48 }}><h1>Review not found</h1></main>;
  const comments = await sql`SELECT * FROM review_comments WHERE render_job_id = ${job.id} ORDER BY timestamp_seconds ASC, created_at ASC`;
  return <CloudReview orgSlug={slug} job={job as any} initialComments={comments as any[]} />;
}
