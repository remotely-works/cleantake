import { sign } from "node:crypto";
import { Buffer } from "node:buffer";
import { planning, profile } from "../profile.mjs";

const marker = "<!-- cleantake:video -->";

export function appJwt(env) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ iat: now - 60, exp: now + 540, iss: env.GITHUB_APP_ID })).toString("base64url");
  const input = `${header}.${payload}`;
  return `${input}.${sign("RSA-SHA256", Buffer.from(input), env.GITHUB_APP_PRIVATE_KEY).toString("base64url")}`;
}

export async function github(path, token, signal, body, method = body === undefined ? "GET" : "POST") {
  const response = await fetch(`https://api.github.com${path}`, {
    method, headers: {
      Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`,
      "Content-Type": "application/json", "User-Agent": "cleantake-github-app", "X-GitHub-Api-Version": "2022-11-28",
    },
    body: body === undefined ? undefined : JSON.stringify(body), signal, redirect: "manual",
  });
  if (!response.ok) throw new Error(`GitHub HTTP ${response.status} at ${path}`);
  return response.json();
}

export async function installationToken(job, env, signal) {
  const result = await github(`/app/installations/${job.installationId}/access_tokens`, appJwt(env), signal, { repository_ids: [job.repositoryId], permissions: { pull_requests: "write" } });
  return result.token;
}

export function videoComment(job) {
  if (job.status === "ready") return `${marker}\n### Your PR video is ready\n[Watch the one-minute video](${job.watchUrl})\n\n${profile.narrator} narration · ${profile.theme} theme · ${profile.music ? "Music" : "No music"}\n\nSource: \`${job.headSha.slice(0, 12)}\`. This signed viewing link expires ${new Date(job.result.expiresAt).toISOString().slice(0, 10)}. Anyone holding the link can view it until expiry.`;
  const configuration = [
    `theme: ${profile.theme}`, `duration_seconds: ${profile.duration}`,
    `resolution: ${profile.width}x${profile.height}`, `language: ${profile.language}`,
    `narrator: ${profile.narrator}`, `music: ${profile.music}`,
    `planning_model: ${planning.model}`, `reasoning_effort: ${planning.reasoningEffort}`,
  ].join("\n");
  return `${marker}\n### Preparing your PR video\nQueued on Jan's Mac. Cleantake will read the PR changes, plan the film, generate Jan's narration, then render and upload the video and thumbnail.\n\n\`\`\`yaml\n${configuration}\n\`\`\`\n\nSource: \`${job.headSha.slice(0, 12)}\`. I'll update this comment with the viewing link when it's ready. The job waits while the Mac is offline; this does not block merging.`;
}

async function graphql(query, variables, token, signal) {
  let result;
  try { result = await github("/graphql", token, signal, { query, variables }); }
  catch (error) { throw new Error(`GitHub PR reaction ${query.startsWith("query") ? "read" : "update"} failed: ${error.message}`); }
  if (result.errors?.length) throw new Error(`GitHub PR reaction failed: ${result.errors.map(error => error.message).join("; ")}`);
  return result.data;
}

async function setVideoReaction(job, pr, token, signal) {
  const state = await graphql("query VideoReaction($subject: ID!) { node(id: $subject) { ... on PullRequest { reactionGroups { content viewerHasReacted } } } }", { subject: pr.node_id }, token, signal);
  const groups = state?.node?.reactionGroups;
  if (!Array.isArray(groups)) throw new Error("GitHub did not return reaction state for the original PR description.");
  const next = job.status === "ready" ? "THUMBS_UP" : "EYES";
  const previous = job.status === "ready" ? "EYES" : "THUMBS_UP";
  const add = !groups.some(group => group.content === next && group.viewerHasReacted);
  const remove = groups.some(group => group.content === previous && group.viewerHasReacted);
  if (!add && !remove) return;
  await graphql("mutation VideoReaction($subject: ID!, $next: ReactionContent!, $previous: ReactionContent!, $add: Boolean!, $remove: Boolean!) { addReaction(input: {subjectId: $subject, content: $next}) @include(if: $add) { reaction { content } } removeReaction(input: {subjectId: $subject, content: $previous}) @include(if: $remove) { reaction { content } } }", { subject: pr.node_id, next, previous, add, remove }, token, signal);
}

export async function publishJob(job, env) {
  const signal = AbortSignal.timeout(25000);
  const token = await installationToken(job, env, signal);
  const pr = await github(`/repos/${job.repository}/pulls/${job.number}`, token, signal);
  if (pr.head.sha !== job.headSha) throw new Error("The PR head changed before publication. Do not present this draft as the latest change.");
  const body = videoComment(job);
  const path = `/repos/${job.repository}/issues/${job.number}/comments`;
  let comment;
  for (let page = 1; ; page += 1) {
    const comments = await github(`${path}?per_page=100&page=${page}`, token, signal);
    const previous = comments.find(comment => comment.performed_via_github_app?.id === Number(env.GITHUB_APP_ID) && comment.body?.includes(marker));
    if (previous) {
      comment = await github(`/repos/${job.repository}/issues/comments/${previous.id}`, token, signal, { body }, "PATCH");
      break;
    }
    if (comments.length < 100) break;
  }
  comment ??= await github(path, token, signal, { body });
  await setVideoReaction(job, pr, token, signal);
  return comment;
}
