import { eligibleRepository } from '../src/repository.mjs';
import { github } from "./runtime.mjs";

const excluded = /(^|\/)(\.env(?:\..*)?|\.dev\.vars(?:\..*)?|auth\.json|credentials(?:\.json)?|secrets?\.json|[^/]*\.(?:pem|key|p12|pfx))$/i;

export async function collectPR(repository, number, expectedSha, videoRequest) {
  if (!Number.isSafeInteger(Number(number)) || Number(number) < 1) throw new Error("Supply a positive PR number.");
  if (!eligibleRepository(await github(`repos/${repository}`))) throw new Error("This repository is not eligible for PR videos.");
  return collectChanges(repository, number, expectedSha, videoRequest);
}

async function collectChanges(repository, number, expectedSha, videoRequest, recap) {
  const pr = await github(`repos/${repository}/pulls/${number}`);
  if (recap && !(Date.parse(pr.merged_at) >= recap.start && Date.parse(pr.merged_at) < recap.end)) {
    throw new Error(`PR #${number} was not merged in the requested period.`);
  }
  if (pr.head.repo?.full_name !== repository) throw new Error("Fork PRs are not enabled.");
  if (expectedSha && pr.head.sha !== expectedSha) throw new Error("The PR head changed. Rejecting this stale job.");
  const files = [];
  const skipped = [];
  const listedFiles = Math.min(pr.changed_files, 3000);
  for (let page = 1; page <= Math.ceil(listedFiles / 100); page++) {
    const changed = await github(`repos/${repository}/pulls/${number}/files?per_page=100&page=${page}`);
    if (changed.length !== Math.min(100, listedFiles - 100 * (page - 1))) throw new Error("GitHub returned an incomplete file list.");
    for (const file of changed) {
      if (excluded.test(file.filename) || excluded.test(file.previous_filename ?? "")) skipped.push({ path: file.filename, reason: "credential file excluded" });
      else if (typeof file.patch !== "string") skipped.push({ path: file.filename, reason: "binary or patch unavailable" });
      else files.push({ path: file.filename, previousPath: file.previous_filename, status: file.status, additions: file.additions, deletions: file.deletions, patch: file.patch });
    }
  }
  const latest = await github(`repos/${repository}/pulls/${number}`);
  if (latest.head.sha !== pr.head.sha || latest.base.sha !== pr.base.sha) throw new Error("The PR changed during collection. Start a new job.");
  if (!files.length && !recap) throw new Error("No eligible text patches are available.");
  return {
    repository, number: pr.number, title: pr.title, description: pr.body ?? "", url: pr.html_url,
    additions: pr.additions, deletions: pr.deletions,
    repositoryId: pr.base.repo.id, baseSha: pr.base.sha, headSha: pr.head.sha, changedFiles: pr.changed_files, files, skipped, videoRequest,
    unlistedByGitHub: pr.changed_files - listedFiles,
  };
}

export async function collectRecap(repository, recap, videoRequest) {
  if (!eligibleRepository(await github(`repos/${repository}`))) throw new Error("This repository is not eligible for recaps.");
  const files = [];
  const budget = Math.floor(80000 / recap.pulls.length);
  for (const number of recap.pulls) {
    const pr = await collectChanges(repository, number, null, videoRequest, recap);
    const excerpts = [];
    let remaining = budget;
    for (const file of pr.files) {
      if (remaining <= 0) break;
      const excerpt = `${file.path}\n${file.patch}`.slice(0, Math.min(remaining, 3000));
      excerpts.push(excerpt);
      remaining -= excerpt.length;
    }
    files.push({ path: `PR-${number}`, title: pr.title, headSha: pr.headSha,
      patch: [pr.description.slice(0, Math.min(500, budget)), ...excerpts].join("\n") });
  }
  return { repository, recap, videoRequest, files };
}

export { sourceLines, changedLines } from "../src/pr-evidence.mjs";
