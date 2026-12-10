import { github, installationToken } from "./github.mjs";
import { enqueueVideo, notifyJob, videoEnabled } from "./video-api.mjs";
import { eligibleRepository } from './repository.mjs';
import { parseVideoRequest } from "./video-request.mjs";

export function mentionsCleantake(body) {
  let fence = null;
  for (const line of String(body ?? "").split("\n")) {
    const delimiter = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (delimiter) {
      if (!fence) fence = delimiter[1];
      else if (delimiter[1][0] === fence[0] && delimiter[1].length >= fence.length) fence = null;
      continue;
    }
    if (fence || /^\s*>|^(?: {4}|\t)/.test(line)) continue;
    const prose = line.replace(/(`+).*?\1/g, "");
    if (/(^|[^\w@-])@cleantake(?:-pr)?(?![\w-])/i.test(prose)) return true;
  }
  return false;
}

export async function triggerMention(payload, env, ctx) {
  const { comment, issue, repository, installation, sender } = payload;
  if (!issue?.pull_request || !videoEnabled(repository.full_name, env)) return new Response("not an enabled PR");
  if (!Number.isSafeInteger(issue.number) || issue.number < 1 || !Number.isSafeInteger(comment?.id) || comment.id < 1) return new Response("invalid comment payload", { status: 400 });
  const user = comment.user;
  if (user?.type !== "User" || !Number.isSafeInteger(user.id) || user.id < 1 || /\[bot\]$/i.test(user.login ?? "") || comment.performed_via_github_app?.id === Number(env.GITHUB_APP_ID) || user.id !== sender?.id || !/^[a-z\d][a-z\d-]{0,38}$/i.test(user.login ?? "") || !mentionsCleantake(comment.body)) return new Response("ignored");
  const context = { repository: repository.full_name, repositoryId: repository.id, installationId: installation.id, number: issue.number };
  const signal = AbortSignal.timeout(15000);
  const token = await installationToken(context, env, signal);
  const permission = await github(`/repos/${context.repository}/collaborators/${user.login}/permission`, token, signal);
  if (!["admin", "maintain", "write"].includes(permission.permission)) return new Response("writer access required");
  const pr = await github(`/repos/${context.repository}/pulls/${issue.number}`, token, signal);
  if (!eligibleRepository(pr.base.repo) || pr.base.repo.id !== repository.id) return new Response("Eligible base repository required");
  let error = pr.state !== "open" ? "PR_CLOSED: Manual generation requires an open pull request."
    : pr.head.repo?.full_name !== repository.full_name ? "FORK_NOT_ENABLED: This pilot supports same-repository pull requests only." : null;
  let request;
  try { request = parseVideoRequest(comment.body); }
  catch (cause) { error = `INVALID_VIDEO_REQUEST: ${cause.message}`; }
  const queued = await enqueueVideo({ ...context, headSha: pr.head.sha, baseSha: pr.base.sha, title: pr.title, author: pr.user?.login,
    request,
    trigger: { id: comment.id, login: user.login, url: `https://github.com/${context.repository}/pull/${issue.number}#issuecomment-${comment.id}` },
    error, failureStage: error ? "Validating the manual request" : null,
  }, env);
  if (!queued.ok) return queued;
  const created = queued.headers.get("x-cleantake-created") === "1";
  const job = await queued.json();
  if (created) ctx.waitUntil(notifyJob(job, env).catch(error => console.error("Cleantake manual response failed:", error.message)));
  return Response.json({ status: job.status, jobId: job.id });
}
