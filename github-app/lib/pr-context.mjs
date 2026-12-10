import { github } from "./runtime.mjs";
import { boundContext } from "../src/pr-evidence.mjs";

const excluded = /(^|\/)(\.env(?:\..*)?|\.dev\.vars(?:\..*)?|auth\.json|credentials(?:\.json)?|secrets?\.json|package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|uv\.lock|poetry\.lock|Cargo\.lock|Gemfile\.lock|[^/]*\.(?:pem|key|p12|pfx))$/i;

export async function collectPR(repository, number, expectedSha, videoRequest) {
  if (!Number.isSafeInteger(Number(number)) || Number(number) < 1) throw new Error("Supply a positive PR number.");
  if (!(await github(`repos/${repository}`)).private) throw new Error("This runner is restricted to private repositories.");
  const pr = await github(`repos/${repository}/pulls/${number}`);
  if (pr.head.repo?.full_name !== repository) throw new Error("Fork PRs are not enabled.");
  if (expectedSha && pr.head.sha !== expectedSha) throw new Error("The PR head changed. Rejecting this stale job.");
  const files = [];
  const skipped = [];
  for (let page = 1; page <= Math.ceil(pr.changed_files / 100); page++) {
    const changed = await github(`repos/${repository}/pulls/${number}/files?per_page=100&page=${page}`);
    if (changed.length !== Math.min(100, pr.changed_files - 100 * (page - 1))) throw new Error("GitHub returned an incomplete file list.");
    for (const file of changed) {
      if (excluded.test(file.filename) || excluded.test(file.previous_filename ?? "")) skipped.push({ path: file.filename, reason: "credential or lock file excluded" });
      else if (typeof file.patch !== "string") skipped.push({ path: file.filename, reason: "binary or patch unavailable" });
      else files.push({ path: file.filename, status: file.status, patch: file.patch });
    }
  }
  const latest = await github(`repos/${repository}/pulls/${number}`);
  if (latest.head.sha !== pr.head.sha || latest.base.sha !== pr.base.sha) throw new Error("The PR changed during collection. Start a new job.");
  if (!files.length) throw new Error("No eligible text patches are available.");
  const context = {
    repository, number: pr.number, title: pr.title, url: pr.html_url,
    repositoryId: pr.base.repo.id, baseSha: pr.base.sha, headSha: pr.head.sha, files, skipped, videoRequest,
  };
  return boundContext(context);
}

export { sourceLines, changedLines } from "../src/pr-evidence.mjs";
