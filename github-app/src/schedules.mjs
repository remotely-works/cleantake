import { appJwt, github } from "./github.mjs";
import { eligibleRepository } from "./repository.mjs";
import { enqueueVideo, notifyJob, videoEnabled } from "./video-api.mjs";

async function schedules(env, names) {
  if (!env.CLOUD_JOB_URL || !env.CLOUD_VIDEOS || !names.length) return [];
  if (!env.CLOUD_SYNC_SECRET) throw new Error("Missing Cloud schedule credentials");
  const url = new URL(env.CLOUD_JOB_URL);
  for (const name of names) url.searchParams.append("repo", name);
  const response = await fetch(url.href, {
    redirect: "manual", signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${env.CLOUD_SYNC_SECRET}`, "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" },
  });
  if (!response.ok) throw new Error(`Cloud schedules HTTP ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data.schedules)) throw new Error("Missing Cloud schedules");
  return data.schedules;
}

export async function shouldFilmPR(env, repository, action) {
  const [schedule] = await schedules(env, [repository]);
  if (!schedule) return action === "opened";
  return schedule.enabled && schedule.frequency === (action === "opened" ? "pr_open" : "pr_merge");
}

async function mergedPulls(repository, token, signal, start, end) {
  const numbers = new Set();
  for (let page = 1; ; page++) {
    const pulls = await github(`/repos/${repository}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`, token, signal);
    for (const pr of pulls) {
      const merged = Date.parse(pr.merged_at);
      if (merged >= start && merged < end && pr.head.repo?.full_name === repository) numbers.add(pr.number);
    }
    if (pulls.length < 100 || Date.parse(pulls.at(-1).updated_at) < start) break;
  }
  return [...numbers].sort((a, b) => a - b);
}

async function queueRecap(env, { repository, frequency }, end) {
  const signal = AbortSignal.timeout(60000);
  const jwt = appJwt(env);
  const installation = await github(`/repos/${repository}/installation`, jwt, signal);
  const { token } = await github(`/app/installations/${installation.id}/access_tokens`, jwt, signal, {
    repositories: [repository.split("/")[1]], permissions: { pull_requests: "read" },
  });
  const repo = await github(`/repos/${repository}`, token, signal);
  if (repo.full_name.toLowerCase() !== repository || !eligibleRepository(repo)) return;
  const start = end - (frequency === "weekly" ? 7 : 1) * 86400000;
  const pulls = await mergedPulls(repo.full_name, token, signal, start, end);
  if (!pulls.length) return;
  const title = `${frequency === "weekly" ? "Weekly" : "Daily"} recap · ${new Date(end).toISOString().slice(0, 10)} · ${pulls.length} merged PR${pulls.length === 1 ? "" : "s"}`;
  const queued = await enqueueVideo({
    repository: repo.full_name, repositoryId: repo.id, installationId: installation.id,
    title, number: null, headSha: null, recap: { frequency, start, end, pulls },
  }, env);
  if (!queued.ok) throw new Error(`Recap enqueue HTTP ${queued.status} for ${repository}`);
  if (queued.headers.get("x-cleantake-created") === "1") await notifyJob(await queued.json(), env);
}

export async function runSchedules(env, scheduledTime) {
  const names = (env.ALLOWED_REPOSITORIES ?? "").toLowerCase().split(",").map(name => name.trim())
    .filter(name => name && videoEnabled(name, env));
  const end = Math.floor(scheduledTime / 60000) * 60000;
  const date = new Date(end);
  const time = date.toISOString().slice(11, 16);
  const due = (await schedules(env, names)).filter(row => names.includes(row.repository) && row.enabled && row.time === time
    && (row.frequency === "daily" || (row.frequency === "weekly" && date.getUTCDay() === 1)));
  const results = await Promise.allSettled(due.map(row => queueRecap(env, row, end)));
  const failures = results.filter(result => result.status === "rejected");
  if (failures.length) throw new AggregateError(failures.map(result => result.reason), "Could not queue scheduled recaps");
}
