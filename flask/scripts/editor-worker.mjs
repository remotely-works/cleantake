import { spawn } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import {
  getProject,
  meta,
  runState,
  atomic,
  checkpoint,
  recordExport,
  release,
  message,
  messages,
  now,
  engine,
  skill,
  restoreSource,
} from "../lib/editor/storage.mjs";
import { refresh } from "../lib/editor/preview.mjs";

const project = await getProject(process.argv[2]);
let run = await runState(project),
  child = null,
  cancelled = false,
  lastSteering = run.at;
async function stop() {
  cancelled = true;
  try {
    if (child?.pid) process.kill(-child.pid, "SIGTERM");
  } catch {}
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
const previewTimer = setInterval(() => refresh(project).catch(() => {}), 1200);
function command(binary, args, input) {
  return new Promise((resolve, reject) => {
    if (cancelled) return reject(new Error("Cancelled"));
    child = spawn(binary, args, {
      cwd: project.directory,
      detached: true,
      env: { ...process.env, DO_NOT_TRACK: "1" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const timeout = setTimeout(
      () => {
        cancelled = true;
        try {
          process.kill(-child.pid, "SIGTERM");
        } catch {}
      },
      15 * 60 * 1000,
    );
    let output = "",
      error = "",
      buffer = "";
    child.stdout.on("data", (chunk) => {
      output += chunk;
      buffer += chunk;
      let split;
      while ((split = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, split);
        buffer = buffer.slice(split + 1);
        try {
          const event = JSON.parse(line);
          if (
            event.type === "item.completed" &&
            event.item?.type === "agent_message" &&
            !event.item.text.trim().startsWith("{")
          )
            void message(project, {
              role: "assistant",
              text: event.item.text,
              runId: run.id,
              progress: true,
            });
        } catch {}
      }
    });
    child.stderr.on("data", (chunk) => {
      error = (error + chunk).slice(-5000);
    });
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      child = null;
      if (code === 0 && !cancelled) resolve(output);
      else
        reject(
          new Error(cancelled ? "Cancelled" : error || "Agent process failed"),
        );
    });
    child.stdin.end(input);
  });
}
try {
  const base = await checkpoint(
    project,
    run.kind === "export"
      ? "Before export"
      : "Before: " + run.text.slice(0, 65),
    run.id,
  );
  run = { ...run, status: "working", checkpointId: base.id, pid: process.pid };
  await atomic(meta(project, "run.json"), run);
  await message(project, {
    role: "assistant",
    text:
      run.kind === "export"
        ? "Rendering the current video."
        : "I’m working on the project. The preview will update as each valid change is ready.",
    runId: run.id,
  });
  if (run.kind === "export") {
    const output = meta(project, "export.mp4");
    await command(engine, [
      "render",
      project.directory,
      "--output",
      output,
      "--fps",
      "30",
    ]);
    await recordExport(project, output, base.id);
    await message(project, {
      role: "assistant",
      text: "Your video is ready to download or copy to the clipboard.",
      runId: run.id,
    });
  } else {
    await command("codex", ["login", "status"]);
    const guide = await readFile(skill + "/references/flask-editor.md", "utf8");
    const schema = {
      type: "object",
      properties: {
        summary: { type: "string" },
        question: { type: ["string", "null"] },
        options: {
          type: "array",
          items: {
            type: "object",
            properties: { id: { type: "string" }, label: { type: "string" } },
            required: ["id", "label"],
            additionalProperties: false,
          },
        },
      },
      required: ["summary", "question", "options"],
      additionalProperties: false,
    };
    await atomic(meta(project, "answer-schema.json"), schema);
    let next = run.text;
    let commandType = run.command;
    for (let turn = 0; turn < 8; turn++) {
      const history = (await messages(project))
        .slice(-20)
        .map((m) => m.role + ": " + m.text + (m.references?.length ? "\nReferenced context: " + JSON.stringify(m.references) : ""))
        .join("\n");
      const context = await refresh(project);
      const prompt =
        guide +
        (commandType === "trim" ? "\n/trim command: remove only the section described by the user from the referenced scene(s). Interpret typed timestamps as relative to the referenced scene unless the user specifies global time; a selected timeline range is global. If the target or the section to cut is unclear, ask one focused question before editing. Ripple subsequent scene times, keep remaining media in-points and audio/captions synchronized, and reduce the composition duration by the removed time. Do not replace trimming with a split, hiding content, or masking. Preserve unrelated content.\n" : "") +
        "\n\nHyperFrames executable: " +
        engine +
        "\nProject directory: " +
        project.directory +
        "\nCurated catalog: " +
        skill +
        "/references/catalog.json\nCurrent elements and scenes: " +
        JSON.stringify(context) +
        "\nSelected context: " +
        JSON.stringify(run.selection) +
        "\nExplicitly referenced assets, annotations, versions, scenes and layers:\n" +
        JSON.stringify(run.references || []) +
        "\nVersion source directories are read-only references. Apply changes only to the live project. Inspect referenced media when needed.\nConversation:\n" +
        history +
        "\n\nRequest: " +
        next +
        "\nReturn a JSON summary and an optional clarification question. Do not include markdown fences.";
      const result = meta(project, "answer.json");
      await command(
        "codex",
        [
          "exec",
          "--ignore-user-config",
          "--ignore-rules",
          "--skip-git-repo-check",
          "--sandbox",
          "workspace-write",
          "--json",
          "-c",
          'approval_policy="never"',
          "-c",
          "project_doc_max_bytes=0",
          "-c",
          "mcp_servers={}",
          "-c",
          "features.multi_agent=false",
          "-c",
          "features.hooks=false",
          "--output-schema",
          meta(project, "answer-schema.json"),
          "--output-last-message",
          result,
          "-",
        ],
        prompt,
      );
      const answer = JSON.parse(await readFile(result, "utf8"));
      await message(project, {
        role: "assistant",
        text: answer.question || answer.summary,
        runId: run.id,
        question: !!answer.question,
        options: answer.options || [],
      });
      if (answer.question) {
        run.status = "awaiting_input";
        break;
      }
      const pending = (await messages(project)).filter(
        (m) => m.steering && m.at > lastSteering,
      );
      if (!pending.length) break;
      lastSteering = pending.at(-1).at;
      commandType = pending.some((message) => message.command === "trim") ? "trim" : null;
      next =
        "Apply these additional instructions to the same project:\n" +
        pending.map((m) => m.text).join("\n");
    }
    if (!cancelled) {
      const result = await refresh(project);
      if (result.error) throw new Error(result.error);
      await command(engine, ["check", project.directory, "--json"]);
      const saved = await checkpoint(project, run.text.slice(0, 90), run.id);
      run.completedCheckpoint = saved.id;
    }
  }
  if (cancelled) throw new Error("Cancelled");
  await release(project, {
    ...run,
    status: run.status === "awaiting_input" ? "awaiting_input" : "completed",
    endedAt: now(),
  });
} catch (error) {
  if (run.checkpointId)
    await restoreSource(project, run.checkpointId).catch(() => {});
  await refresh(project).catch(() => {});
  await message(project, {
    role: "assistant",
    text: cancelled
      ? "Stopped. The starting checkpoint has been restored."
      : `The run could not finish. The starting checkpoint is restored. ${String(error.message).slice(-700)}`,
    runId: run.id,
  });
  await release(project, {
    ...run,
    status: cancelled ? "cancelled" : "failed",
    error: String(error.message).slice(-1000),
    endedAt: now(),
  });
} finally {
  clearInterval(previewTimer);
  await rm(meta(project, "cancel"), { force: true });
}
