import { cloudRequest, github, installationToken } from "./github.mjs";
import { eligibleRepository } from "./repository.mjs";
import { enqueueVideo, notifyJob } from "./video-api.mjs";

async function mergedPulls(repo, token, signal, start, end) {
  const numbers = new Set();
  for (let page = 1; ; page++) {
    const pulls = await github(`/repos/${repo.full_name}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`, token, signal);
    for (const pr of pulls) {
      const merged = Date.parse(pr.merged_at);
      if (merged >= start && merged < end && pr.head.repo?.id === repo.id) numbers.add(pr.number);
    }
    if (pulls.length < 100 || Date.parse(pulls.at(-1).updated_at) < start) break;
  }
  return [...numbers].sort((a, b) => a - b);
}

async function queueRecap(env, { repository, installationId, frequency }, end) {
  const signal = AbortSignal.timeout(60000);
  const token = await installationToken({ repository, installationId }, env, signal, { pull_requests: "read" });
  const repo = await github(`/repos/${repository}`, token, signal);
  if (repo.full_name.toLowerCase() !== repository || !eligibleRepository(repo)) return;
  const start = end - (frequency === "weekly" ? 7 : 1) * 86400000;
  const pulls = await mergedPulls(repo, token, signal, start, end);
  if (!pulls.length) return;
  const title = `${frequency === "weekly" ? "Weekly" : "Daily"} recap · ${new Date(end).toISOString().slice(0, 10)} · ${pulls.length} merged PR${pulls.length === 1 ? "" : "s"}`;
  const queued = await enqueueVideo({
    repository: repo.full_name, repositoryId: repo.id, installationId,
    title, number: null, headSha: null, recap: { frequency, start, end, pulls },
  }, env);
  if (!queued.ok) throw new Error(`Recap enqueue HTTP ${queued.status} for ${repository}`);
  if (queued.headers.get("x-cleantake-created") === "1") await notifyJob(await queued.json(), env);
}

export async function runSchedules(env, scheduledTime) {
  const end = Math.floor(scheduledTime / 60000) * 60000;
  const date = new Date(end);
  const time = date.toISOString().slice(11, 16);
  const { schedules } = await cloudRequest(env, `?due=${encodeURIComponent(time)}`, AbortSignal.timeout(8000));
  const due = schedules.filter(row => row.enabled && row.time === time
    && (row.frequency === "daily" || (row.frequency === "weekly" && date.getUTCDay() === 1)));
  const results = await Promise.allSettled(due.map(row => queueRecap(env, row, end)));
  const failures = results.filter(result => result.status === "rejected");
  if (failures.length) throw new AggregateError(failures.map(result => result.reason), "Could not queue scheduled recaps");
}
