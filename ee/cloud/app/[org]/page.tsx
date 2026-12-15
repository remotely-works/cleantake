import Link from "next/link";
import { ArrowRight, CircleAlert, Clock3, Film, GitPullRequest, LoaderCircle, Play } from "lucide-react";
import { getSql } from "@/db/client.mjs";
import { requireWorkspace, type OrgParams } from "@/lib/workspace";
import { RepositorySelect } from "@/components/RepositorySelect";
import { FeedRefresh } from "@/components/FeedRefresh";

const states = {
  queued: { label: "Queued", Icon: Clock3 },
  running: { label: "Generating", Icon: LoaderCircle },
  completed: { label: "Ready to watch", Icon: Play },
  failed: { label: "Failed", Icon: CircleAlert },
};
const dateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC", timeZoneName: "short" });

export default async function VideoFeed({ params, searchParams }: OrgParams & { searchParams: Promise<{ repo?: string; page?: string }> }) {
  const { org } = await params;
  const { repo = "", page: input } = await searchParams;
  const requestedPage = Number(input);
  const page = Number.isSafeInteger(requestedPage * 12) && requestedPage > 0 && Number.isInteger(requestedPage) ? requestedPage : 1;
  const base = `/${org}`;
  function feedUrl(page: number) {
    const query = new URLSearchParams();
    if (repo) query.set("repo", repo);
    if (page > 1) query.set("page", String(page));
    return query.size ? `${base}?${query}` : base;
  }
  const viewer = await requireWorkspace(org, feedUrl(page).slice(base.length));
  const sql = getSql();
  const pageSize = 12;
  const [repos, jobs] = await Promise.all([
    sql`SELECT r.full_name FROM repositories r WHERE r.org_id = ${viewer.org_id}
        AND (r.connection_mode <> 'none' OR EXISTS (SELECT 1 FROM render_jobs j WHERE j.repository_id = r.id AND j.org_id = r.org_id))
        ORDER BY full_name`,
    sql`WITH films AS (
          SELECT CASE WHEN j.audit_json->>'source' = 'project' AND left(j.id, 4) = 'cut_' THEN j.batch_id ELSE j.id END AS film_id,
            j.id, j.status, j.created_at, j.pr_title, j.pr_number, j.duration_seconds, r.full_name,
            j.thumbnail_storage_key IS NOT NULL AS has_thumbnail,
            CASE WHEN left(j.id, 4) = 'cut_' THEN j.audit_json->>'title' END AS title,
            CASE WHEN left(j.id, 4) = 'cut_' THEN (j.audit_json->>'version')::int END AS version
          FROM render_jobs j LEFT JOIN repositories r ON r.id = j.repository_id AND r.org_id = j.org_id
          WHERE j.org_id = ${viewer.org_id} ${repo ? sql`AND r.full_name = ${repo}` : sql` `}
        ) SELECT * FROM (SELECT DISTINCT ON (film_id) * FROM films ORDER BY film_id, version DESC) latest
        ORDER BY created_at DESC, id DESC LIMIT ${pageSize + 1} OFFSET ${(page - 1) * pageSize}`,
  ]);
  const canCreate = viewer.role !== 'reviewer';
  return <main className="workpage">
    <FeedRefresh />
    <header className="page-head">
      <h1>Videos for review</h1>
      <RepositorySelect label="Filter videos by repository" value={repo} options={[{ value: "", label: "All repositories" }, ...repos.map(r => ({ value: r.full_name, label: r.full_name }))]} />
    </header>
    {jobs.length ? <ul className="feed">{jobs.slice(0, pageSize).map(job => {
      const { label, Icon } = states[job.status];
      const ready = job.status === "completed";
      const seconds = Math.round(job.duration_seconds || 0);
      return <li key={job.id}><Link className="feed-card" href={`${base}/reviews/${job.film_id}`}>
        <div className={`poster ${job.status}`}>
          {job.version ? <video muted playsInline preload="metadata" src={`/v1/renders/${job.id}/video#t=0.1`} /> : ready && job.has_thumbnail ? <img src={`/v1/renders/${job.id}/thumbnail`} alt="" loading="lazy" /> : <Icon size={30} />}
          {ready && seconds > 0 && <span className="runtime">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>}
        </div>
        <div className="feed-copy"><div className="repo-line">{job.version ? <><Film size={15} />Project · Version {job.version}</> : <><GitPullRequest size={15} />{job.full_name || org}{job.pr_number && ` · #${job.pr_number}`}</>}</div>
          <h2>{job.title || job.pr_title || (job.pr_number ? `Pull request #${job.pr_number}` : "Cloud render")}</h2>
          <div className="job-meta"><span className={`status ${job.status}`}>{label}</span><time dateTime={job.created_at.toISOString()}>{dateFormat.format(job.created_at)}</time></div>
        </div><ArrowRight className="card-arrow" size={19} />
      </Link></li>;
    })}</ul> : <section className="empty">
      {repo || page > 1 ? <Link href={base}>No matching videos. Show all videos</Link> : canCreate ? <>
        <h2>Start in Claude Code</h2>
        <p>Open your product repository and ask the CleanTake plugin for a video.</p>
        <code>/cleantake:cleantake Show how this change helps a customer in 30 seconds.</code>
        <p>Watch the first cut in Claude. Ask for changes there, or say “Open this in the CleanTake editor” to share it privately with {org}.</p>
        <Link href={`${base}/explore`}>Explore launch videos for inspiration</Link>
      </> : <p>Videos shared with this team will appear here for review.</p>}
    </section>}
    {(page > 1 || jobs.length > pageSize) && <nav className="pagination" aria-label="Feed pages">{page > 1 && <Link href={feedUrl(page - 1)}>← Newer videos</Link>}{jobs.length > pageSize && <Link href={feedUrl(page + 1)}>Older videos →</Link>}</nav>}
  </main>;
}
