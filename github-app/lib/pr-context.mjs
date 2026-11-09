import { github, operator, requireOperator } from "./runtime.mjs";

const excluded = /(^|\/)(\.env(?:\..*)?|\.dev\.vars(?:\..*)?|auth\.json|credentials(?:\.json)?|secrets?\.json|package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|uv\.lock|poetry\.lock|Cargo\.lock|Gemfile\.lock|[^/]*\.(?:pem|key|p12|pfx))$/i;

export async function collectPR(repository, number, expectedSha, maxBytes = 60000) {
  await requireOperator();
  if (!operator.repositories.includes(repository) || repository.split("/")[0] !== operator.organization) throw new Error(`Repository ${repository} is not enabled.`);
  if (!Number.isSafeInteger(Number(number)) || Number(number) < 1) throw new Error("Supply a positive PR number.");
  if (!(await github(`repos/${repository}`)).private) throw new Error("This runner is restricted to private repositories.");
  const pr = await github(`repos/${repository}/pulls/${number}`);
  if (pr.head.repo?.full_name !== repository) throw new Error("Fork PRs are not enabled.");
  if (expectedSha && pr.head.sha !== expectedSha) throw new Error("The PR head changed. Rejecting this stale job.");
  if (pr.changed_files > 60) throw new Error("This pilot accepts at most 60 changed files.");
  const files = [];
  const skipped = [];
  const changed = await github(`repos/${repository}/pulls/${number}/files?per_page=100`);
  if (changed.length !== pr.changed_files) throw new Error("GitHub returned an incomplete file list.");
  for (const file of changed) {
    if (excluded.test(file.filename) || excluded.test(file.previous_filename ?? "")) skipped.push({ path: file.filename, reason: "credential or lock file excluded" });
    else if (typeof file.patch !== "string") skipped.push({ path: file.filename, reason: "binary or patch unavailable" });
    else files.push({ path: file.filename, status: file.status, patch: file.patch });
  }
  const latest = await github(`repos/${repository}/pulls/${number}`);
  if (latest.head.sha !== pr.head.sha || latest.base.sha !== pr.base.sha) throw new Error("The PR changed during collection. Start a new job.");
  if (!files.length) throw new Error("No eligible text patches are available.");
  const context = {
    repository, number: pr.number, title: pr.title, url: pr.html_url,
    repositoryId: pr.base.repo.id, baseSha: pr.base.sha, headSha: pr.head.sha, files, skipped,
  };
  if (Buffer.byteLength(JSON.stringify(context)) > maxBytes) throw new Error(`The PR exceeds this pilot's ${maxBytes / 1000} KB patch budget.`);
  return context;
}

export function sourceLines(file) {
  return file.patch.split("\n").filter(line => /^[ +\-]/.test(line) && !/^(---|\+\+\+)/.test(line)).map(line => line.slice(1));
}

export function changedLines(file, sign) {
  return file.patch.split("\n").filter(line => line.startsWith(sign) && !line.startsWith(sign.repeat(3))).map(line => line.slice(1));
}
