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
    sql`SELECT full_name FROM repositories r WHERE r.org_id = ${viewer.org_id}
        AND (r.connection_mode <> 'none' OR EXISTS (SELECT 1 FROM render_jobs j WHERE j.repository_id = r.id AND j.org_id = r.org_id))
        ORDER BY full_name`,
    sql`SELECT j.id, j.status, j.created_at, j.pr_title, j.pr_number, j.duration_seconds,
               j.thumbnail_storage_key IS NOT NULL AS has_thumbnail, r.full_name
        FROM render_jobs j LEFT JOIN repositories r ON r.id = j.repository_id AND r.org_id = j.org_id
        WHERE j.org_id = ${viewer.org_id} ${repo ? sql`AND r.full_name = ${repo}` : sql` `}
        ORDER BY j.created_at DESC, j.id DESC LIMIT ${pageSize + 1} OFFSET ${(page - 1) * pageSize}`,
  ]);
  return <main className="workpage">
    <FeedRefresh />
    <header className="page-head"><h1>Video feed</h1>
      <RepositorySelect label="Repository" value={repo} options={[{ value: "", label: "All repositories" }, ...repos.map(r => ({ value: r.full_name, label: r.full_name }))]} />
    </header>
    {jobs.length ? <ul className="feed">{jobs.slice(0, pageSize).map(job => {
      const { label, Icon } = states[job.status];
      const ready = job.status === "completed";
      const seconds = Math.round(job.duration_seconds || 0);
      return <li key={job.id}><Link className="feed-card" href={`${base}/reviews/${job.id}`}>
        <div className={`poster ${job.status}`}>
          {ready && job.has_thumbnail ? <img src={`/v1/renders/${job.id}/thumbnail`} alt="" loading="lazy" /> : <Icon size={30} />}
          {ready && seconds > 0 && <span className="runtime">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>}
        </div>
        <div className="feed-copy"><div className="repo-line"><GitPullRequest size={15} />{job.full_name || org}{job.pr_number && ` · #${job.pr_number}`}</div>
          <h2>{job.pr_title || (job.pr_number ? `Pull request #${job.pr_number}` : "Cloud render")}</h2>
          <div className="job-meta"><span className={`status ${job.status}`}>{label}</span><time dateTime={job.created_at.toISOString()}>{dateFormat.format(job.created_at)}</time></div>
        </div><ArrowRight className="card-arrow" size={19} />
      </Link></li>;
    })}</ul> : <section className="empty"><Film size={32} /><h2>No videos here yet</h2><p>Videos appear here when a render is queued.</p><Link href={`${base}/settings/repositories`}>View repositories</Link></section>}
    {(page > 1 || jobs.length > pageSize) && <nav className="pagination" aria-label="Feed pages">{page > 1 && <Link href={feedUrl(page - 1)}>← Newer videos</Link>}{jobs.length > pageSize && <Link href={feedUrl(page + 1)}>Older videos →</Link>}</nav>}
  </main>;
}
