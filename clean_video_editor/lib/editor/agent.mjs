import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const toolLabel = (name, input = {}) => {
  if (name === "Edit" || name === "Write") return `Edit ${String(input.file_path || "source").split("/").at(-1)}`;
  if (name === "Read") return `Read ${String(input.file_path || "file").split("/").at(-1)}`;
  if (name === "Grep" || name === "Glob") return "Search project";
  if (name === "Bash") return "Run command";
  return name.replace(/^mcp__.+?__/, "");
};

const providers = {
  codex: {
    binary: "codex",
    loginCheck: ["login", "status"],
    args({ schemaFile, resultFile, sandbox, mcp }) {
      const environment = mcp && `{${Object.entries(mcp.env || {}).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join(", ")}}`;
      const tools = mcp ? ["-c", `mcp_servers.${mcp.name}.command=${JSON.stringify(mcp.command)}`, "-c", `mcp_servers.${mcp.name}.args=${JSON.stringify(mcp.args)}`, "-c", `mcp_servers.${mcp.name}.env=${environment}`] : [];
      return ["exec", "--ignore-user-config", "--ignore-rules", "--skip-git-repo-check", "--sandbox", sandbox, "--json", "-c", 'approval_policy="never"', "-c", "project_doc_max_bytes=0", "-c", "mcp_servers={}", ...tools, "-c", "features.multi_agent=false", "-c", "features.hooks=false", "--output-schema", schemaFile, "--output-last-message", resultFile, "-"];
    },
    async result({ resultFile }) {
      return JSON.parse(await readFile(resultFile, "utf8"));
    },
    events() {
      return (event) => {
        const item = event.item;
        if (!["item.started", "item.updated", "item.completed"].includes(event.type) || !["command_execution", "file_change", "mcp_tool_call"].includes(item?.type)) return null;
        const paths = (item.changes || []).map((change) => change.path);
        const label = item.type === "file_change" ? `Edit ${paths.map((file) => file.split("/").at(-1)).join(", ") || "source"}` : item.type === "mcp_tool_call" ? item.tool || "Use tool" : /(?:^|\s)(?:rg|grep|find)\s/.test(item.command || "") ? "Search project" : "Run command";
        return { id: item.id, label, state: event.type === "item.completed" ? item.status === "failed" || item.exit_code ? "failed" : "completed" : "working", details: [item.command, item.aggregated_output, item.error ? JSON.stringify(item.error) : null].filter(Boolean) };
      };
    },
  },
  claude: {
    binary: "claude",
    loginCheck: ["auth", "status"],
    args({ schema, sandbox, mcp }) {
      const servers = mcp ? { [mcp.name]: { command: mcp.command, args: mcp.args, env: mcp.env || {} } } : {};
      return ["-p", "--output-format", "stream-json", "--verbose", "--json-schema", JSON.stringify(schema), "--strict-mcp-config", "--mcp-config", JSON.stringify({ mcpServers: servers }), "--setting-sources", "", "--no-session-persistence", "--permission-mode", sandbox === "read-only" ? "dontAsk" : "acceptEdits", "--tools", sandbox === "read-only" ? "Read,Glob,Grep" : "Read,Glob,Grep,Edit,Write", ...(mcp ? ["--allowedTools", `mcp__${mcp.name}__*`] : [])];
    },
    async result({ output }) {
      const final = output.trim().split("\n").map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter((event) => event?.type === "result").at(-1);
      if (!final || final.is_error || !final.structured_output) throw new Error(final?.result || "Agent returned no structured result");
      return final.structured_output;
    },
    events() {
      const calls = new Map();
      return (event) => {
        for (const block of event.message?.content || []) {
          if (event.type === "assistant" && block.type === "tool_use" && block.name !== "StructuredOutput") {
            calls.set(block.id, block);
            return { id: block.id, label: toolLabel(block.name, block.input), state: "working", details: [JSON.stringify(block.input)] };
          }
          if (event.type === "user" && block.type === "tool_result" && calls.has(block.tool_use_id)) {
            const call = calls.get(block.tool_use_id);
            const text = Array.isArray(block.content) ? block.content.map((part) => part.text || "").join("\n") : String(block.content || "");
            return { id: call.id, label: toolLabel(call.name, call.input), state: block.is_error ? "failed" : "completed", details: [JSON.stringify(call.input), text.slice(0, 4000)] };
          }
        }
        return null;
      };
    },
  },
};

/** Return the configured agent adapter: `CLEAN_VIDEO_AGENT` selects `codex` (default) or `claude`. */
export function agent() {
  const name = process.env.CLEAN_VIDEO_AGENT || "codex";
  const provider = providers[name];
  if (!provider) throw new Error(`Unknown agent "${name}". Use codex or claude.`);
  return { name, ...provider };
}

/** Run the agent once with a JSON schema and return its structured answer; used for short read-only jobs. */
export async function askAgent(prompt, schema, { timeout = 120000, signal } = {}) {
  const provider = agent();
  const directory = await mkdtemp(path.join(os.tmpdir(), "clean-video-agent-"));
  const files = { schema, schemaFile: path.join(directory, "schema.json"), resultFile: path.join(directory, "answer.json") };
  try {
    await writeFile(files.schemaFile, JSON.stringify(schema));
    const output = await new Promise((resolve, reject) => {
      const child = spawn(provider.binary, provider.args({ ...files, sandbox: "read-only" }), { cwd: directory, env: { ...process.env, DO_NOT_TRACK: "1", TMPDIR: os.tmpdir() }, stdio: ["pipe", "pipe", "pipe"] });
      let stdout = "", stderr = "";
      const stop = () => child.kill("SIGTERM");
      const timer = setTimeout(() => { stop(); reject(new Error(`${provider.name} timed out`)); }, timeout);
      signal?.addEventListener("abort", stop, { once: true });
      child.stdout.on("data", (chunk) => { stdout += chunk; });
      child.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-2000); });
      child.on("error", (error) => { clearTimeout(timer); reject(error); });
      child.on("close", (code) => { clearTimeout(timer); if (code === 0) resolve(stdout); else reject(new Error(stderr.trim() || `${provider.name} exited with ${code}`)); });
      child.stdin.on("error", () => {});
      child.stdin.end(prompt);
    });
    return await provider.result({ ...files, output });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
