import { planning, profile } from "../profile.mjs";
import { failureBlock } from "../failure.mjs";

const marker = job => job.trigger ? `<!-- cleantake:video:request-${job.trigger.id} -->` : "<!-- cleantake:video -->";

export async function cloudRequest(env, path, signal, body) {
  if (!env.CLOUD_JOB_URL || !env.CLOUD_SYNC_SECRET) throw new Error("Cloud renderer authorization is not configured.");
  const response = await fetch(`${env.CLOUD_JOB_URL}${path}`, {
    method: body ? "POST" : "GET", redirect: "error", signal,
    headers: { Authorization: `Bearer ${env.CLOUD_SYNC_SECRET}`, "Content-Type": "application/json", "User-Agent": "cleantake-github-app" },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Cloud renderer authorization HTTP ${response.status}`);
  return response.json();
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

export async function installationToken(job, env, signal, permissions = { pull_requests: "write" }) {
  const { repository, installationId, repositoryId } = job;
  const { token } = await cloudRequest(env, "/token", signal, { repository, installationId, repositoryId, access: permissions.pull_requests });
  if (!token) throw new Error("Cloud did not issue a repository token.");
  return token;
}

export function videoComment(job) {
  const selected = job.profile ?? profile;
  const proof = job.result?.planning;
  const planningSource = proof?.provider === "ai-api-sub-bridge" ? "Mac mini (`ai-api-sub-bridge`)"
    : proof?.provider === "openrouter" ? "OpenRouter fallback (`openrouter`)" : "not verified";
  const evidence = Number.isInteger(proof?.inspectedFiles) && Number.isInteger(proof?.changedFiles)
    ? ` · Patches supplied to planner: ${proof.inspectedFiles} of ${proof.changedFiles} changed files` : "";
  const request = job.trigger ? `\n\nRequested by @${job.trigger.login}: [manual trigger](${job.trigger.url}).` : "";
  if (job.error) return `${marker(job)}\n### Video generation failed\nI couldn't finish this request while ${String(job.failureStage ?? "generating the video").toLowerCase()}.\n\n${failureBlock(job.error)}\n\nSource: \`${job.headSha.slice(0, 12)}\`. Fix the cause, then post a new \`@cleantake\` comment to retry the current PR head.${request}`;
  if (job.status === "ready") return `${marker(job)}\n### Your PR video is ready\n[Watch the ${job.result.duration ? Math.round(job.result.duration) + "-second " : ""}video](${job.watchUrl})\n\n${selected.narrator} narration · ${selected.theme} theme · ${selected.music ? "Music" : "No music"}${proof?.model ? ` · Planned with ${proof.model}` : ""} · Planning source: ${planningSource}${evidence}\n\nSource: \`${job.headSha.slice(0, 12)}\`. This viewing link expires ${new Date(job.result.expiresAt).toISOString().slice(0, 10)}. Anyone holding the link can view it until expiry.${request}`;
  const configuration = [
    `theme: ${selected.theme}`, `duration_target: ${selected.duration ? selected.duration + "s" : "chosen by planner"}`,
    `resolution: ${selected.width}x${selected.height}`, `language: ${selected.language}`,
    `narrator: ${selected.narrator}`, `music: ${selected.music}`,
    ...(job.request?.title ? [`title: ${JSON.stringify(job.request.title)}`] : []),
    ...(job.request?.focus ? [`focus: ${JSON.stringify(job.request.focus)}`] : []),
    `planning_model: ${planning.model}`, `reasoning_effort: ${planning.reasoningEffort}`,
  ].join("\n");
  return `${marker(job)}\n### Preparing your PR video\nQueued for rendering. Cleantake will read the PR changes, plan the film, generate ${selected.narrator}'s narration, then render and upload the video and thumbnail.\n\n\`\`\`yaml\n${configuration}\n\`\`\`\n\nSource: \`${job.headSha.slice(0, 12)}\`. I'll update this comment with the viewing link when it's ready. This does not block merging.${request}`;
}

export function supersededFailure(comment, job, appId, latestUrl) {
  if (job.status !== "ready" || job.error || !Number.isFinite(job.createdAt) || comment.performed_via_github_app?.id !== Number(appId)
    || !Number.isFinite(Date.parse(comment.created_at)) || Date.parse(comment.created_at) > job.createdAt) return null;
  const original = comment.body?.match(/<!-- cleantake:original-failure -->\n([\s\S]*)\n<!-- \/cleantake:original-failure -->/)?.[1] ?? comment.body;
  if (!/^<!-- cleantake:video(?::request-\d+)? -->\n### Video generation failed\n/.test(original ?? "")
    || original.startsWith(`${marker(job)}\n`)) return null;
  return `### Earlier attempt — superseded by a successful video\n[Watch the latest video](${job.watchUrl}) · [Successful request](${latestUrl})\n\nSource: \`${job.headSha.slice(0, 12)}\` · ${(job.profile ?? profile).narrator} narration. The failure below belongs to an earlier attempt.\n\n<details>\n<summary>Earlier failure details</summary>\n\n<!-- cleantake:original-failure -->\n${original}\n<!-- /cleantake:original-failure -->\n</details>`;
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
  const next = job.error ? "CONFUSED" : job.status === "ready" ? "THUMBS_UP" : "EYES";
  const active = content => groups.some(group => group.content === content && group.viewerHasReacted);
  const add = !active(next);
  const eyes = next !== "EYES" && active("EYES");
  const thumbs = next !== "THUMBS_UP" && active("THUMBS_UP");
  const confused = next !== "CONFUSED" && active("CONFUSED");
  if (!add && !eyes && !thumbs && !confused) return;
  await graphql("mutation VideoReaction($subject: ID!, $next: ReactionContent!, $add: Boolean!, $eyes: Boolean!, $thumbs: Boolean!, $confused: Boolean!) { addReaction(input: {subjectId: $subject, content: $next}) @include(if: $add) { reaction { content } } removeEyes: removeReaction(input: {subjectId: $subject, content: EYES}) @include(if: $eyes) { reaction { content } } removeThumbs: removeReaction(input: {subjectId: $subject, content: THUMBS_UP}) @include(if: $thumbs) { reaction { content } } removeConfused: removeReaction(input: {subjectId: $subject, content: CONFUSED}) @include(if: $confused) { reaction { content } } }", { subject: pr.node_id, next, add, eyes, thumbs, confused }, token, signal);
}

export async function publishJob(job, env) {
  const signal = AbortSignal.timeout(25000);
  const token = await installationToken(job, env, signal);
  const pr = await github(`/repos/${job.repository}/pulls/${job.number}`, token, signal);
  if (!job.error && pr.head.sha !== job.headSha) throw new Error("The PR head changed before publication. Do not present this draft as the latest change.");
  const body = videoComment(job);
  const path = `/repos/${job.repository}/issues/${job.number}/comments`;
  const history = [];
  for (let page = 1; ; page += 1) {
    const comments = await github(`${path}?per_page=100&page=${page}`, token, signal);
    history.push(...comments);
    if (comments.length < 100) break;
  }
  const previous = history.find(comment => comment.performed_via_github_app?.id === Number(env.CLOUD_APP_ID) && comment.body?.includes(marker(job)));
  const comment = previous
    ? await github(`/repos/${job.repository}/issues/comments/${previous.id}`, token, signal, { body }, "PATCH")
    : await github(path, token, signal, { body });
  if (pr.state === "open" && pr.head.sha === job.headSha) {
    try {
      await setVideoReaction(job, pr, token, signal);
    } catch (error) {
      console.warn("Cleantake could not update the PR reaction:", error.message);
    }
  }
  for (const older of history) {
    if (older.id === comment.id) continue;
    const replacement = supersededFailure(older, job, env.CLOUD_APP_ID, comment.html_url);
    if (!replacement || replacement === older.body) continue;
    try {
      await github(`/repos/${job.repository}/issues/comments/${older.id}`, token, signal, { body: replacement }, "PATCH");
    } catch {
      // History cleanup must not turn a published video into a failed generation.
      console.warn("Cleantake could not mark an earlier failure as superseded.");
    }
  }
  return comment;
}
