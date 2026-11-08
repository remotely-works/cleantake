const session = document.querySelector('meta[name="cleantake-session"]').content;
const element = id => document.getElementById(id);
let busy = false;
let jobsSnapshot = "";

async function api(path, body) {
  const response = await fetch(path, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json", "X-Cleantake-Session": session }, body: JSON.stringify(body),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error ?? "The request failed.");
  return value;
}

function displayJobs(jobs) {
  const snapshot = JSON.stringify(jobs);
  if (snapshot === jobsSnapshot) return;
  jobsSnapshot = snapshot;
  const container = element("jobs");
  container.replaceChildren();
  if (!jobs.length) {
    const empty = document.createElement("p");
    empty.className = "quiet";
    empty.textContent = "No production jobs yet. Open a new Cleantake PR or submit an existing PR here.";
    container.append(empty);
  }
  for (const job of jobs) {
    const row = document.createElement("div");
    row.className = "job";
    const details = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = `${job.repository} #${job.number} · ${job.title}`;
    const progress = document.createElement("p");
    progress.textContent = job.error ?? job.progress ?? "Waiting for this Mac.";
    details.append(title, progress);
    if (job.watchUrl) {
      const link = document.createElement("a");
      link.href = job.watchUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Watch draft video";
      details.append(link);
    }
    const state = document.createElement("span");
    state.className = `state ${job.status}`;
    state.textContent = job.status;
    row.append(details, state);
    container.append(row);
  }
}

async function refresh() {
  try {
    const state = await api("/api/status");
    element("operator").textContent = `${state.operator.name}'s production desk`;
    element("auth-status").textContent = state.auth.remote ? (state.auth.connected ? "Private Codex bridge configured; ChatGPT stays on its host" : "Configure the private Codex bridge credential") : state.auth.connected ? "Connected through Codex on this Mac" : "ChatGPT is not connected on this Mac.";
    element("login").textContent = state.login.phase === "awaiting-sign-in" ? "Restart ChatGPT sign-in" : state.auth.connected ? "Reconnect ChatGPT" : "Sign in with ChatGPT";
    busy = state.runner.running;
    element("login").hidden = Boolean(state.auth.remote);
    element("login").disabled = busy || state.login.phase === "starting";
    element("submit").disabled = !state.auth.connected || !state.canSubmit;
    element("runner-status").textContent = state.runner.error ?? (busy ? "Producing a video…" : state.runner.connected ? "Runner ready" : "Webhook connection not configured");
    element("automatic").textContent = state.runner.connected ? "New Cleantake PRs are queued automatically. This Mac must remain online." : "Automatic PR videos are not connected yet.";
    element("login-message").hidden = state.login.phase === "idle";
    element("login-message").textContent = state.login.error ?? (state.login.phase === "connected" ? "ChatGPT sign-in completed." : "Finish sign-in in the OpenAI browser page.");
    element("login-link").hidden = !state.login.url;
    if (state.login.url) element("login-link").href = state.login.url;
    displayJobs(await api("/api/jobs"));
  } catch (error) { element("runner-status").textContent = error.message; }
}

element("login").addEventListener("click", async () => {
  try { await api("/api/login", {}); await refresh(); }
  catch (error) { element("job-message").textContent = error.message; }
});
element("generate").addEventListener("submit", async event => {
  event.preventDefault();
  element("submit").disabled = true;
  try {
    const job = await api("/api/jobs", { repository: element("repository").value, number: Number(element("pr-number").value) });
    element("job-message").textContent = `PR #${job.number} is ${job.status}.`;
    await refresh();
  } catch (error) { element("job-message").textContent = error.message; }
  finally { await refresh(); }
});
element("refresh").addEventListener("click", refresh);
refresh();
setInterval(refresh, 10000);
