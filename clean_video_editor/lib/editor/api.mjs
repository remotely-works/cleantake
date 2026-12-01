import { state, publishState, stateRevision } from "./project-state.mjs";
import { saveShare, activeShare, checkShareSession, unlockShare, shareCookie } from "./shares.mjs";
import { applyCommand } from "./commands.mjs";
import { applyChange } from "./changes.mjs";
import { copyVideo } from "./clipboard.mjs";
import { subtitleOperation } from "./slash-commands.mjs";
import { saveWorkflows } from "./workflows.mjs";
import { allBriefTemplates, saveBriefTemplate, templateFile } from "./brief-templates.mjs";
import { compareVersions } from "./comparisons.mjs";
import { readFile, writeFile, mkdir, stat, cp, rm } from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import { Readable } from "node:stream";
import path from "node:path";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  projectsRoot,
  engineName,
  engineVersion,
  engineSrcDir,
  engineKitsDir,
  uid,
  now,
  atomic,
  json,
  listProjects,
  projectFolder,
  getProject,
  registerProject,
  meta,
  requireIdle,
  message,
  messages,
  checkpoints,
  signature,
  catalog,
  safeFile,
  attachRender,
} from "./storage.mjs";
import { refresh, checkpointPreview } from "./preview.mjs";
import { bridge, withBridge } from "./bridge.mjs";
import { startRun, cancelRun, steer, restore, observe } from "./runs.mjs";
import { thumbnail, versionScrubSheet } from "./thumbnails.mjs";
import { suggestFeedbackLabels } from "./feedback-labels.mjs";
import { transcribe } from "./speech.mjs";
import { editTimeline } from "./timeline.mjs";
import { saveBrief } from "./brief.mjs";
import { versionDiff } from "./version-diff.mjs";
import { undoChatTurn, redoChatTurn } from "./chat-history.mjs";
import { generateLayerNames, renameLayer } from "./layer-names.mjs";
import { resolveReferences } from "./references.mjs";
import { readStoryboard, saveStoryboardSelection } from "./storyboard.mjs";
const reply = (value, status = 200) => Response.json(value, { status });
const clean = (s) =>
  String(s).replace(
    /[<>&"']/g,
    (c) =>
      ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export { state } from "./project-state.mjs";
export async function summaries() {
  const projects = (await listProjects()).filter((project) => !project.deletedAt);
  return Promise.all(
    projects.map(async (p) => {
      const read = await json(meta(p, "read.json"), { at: "" });
      const notices = (await messages(p)).filter(
        (m) =>
          (m.role === "comment" || (m.role === "assistant" && !m.progress)) &&
          m.at > read.at,
      );
      return { ...p, folder: projectFolder(p), unread: notices.length, lastUpdate: notices.at(-1)?.text };
    }),
  );
}
export async function createProject(name) {
  const directory = path.join(projectsRoot, "clean_video", uid());
  await mkdir(path.join(directory, "edit"), { recursive: true });
  await mkdir(path.join(directory, "page"), { recursive: true });
  await mkdir(path.join(directory, "scenes"), { recursive: true });
  await mkdir(path.join(directory, "assets"), { recursive: true });
  await cp(path.join(engineKitsDir, "motion.js"), path.join(directory, "page/motion.js"));
  await writeFile(
    path.join(directory, "film.mjs"),
    `import { readFileSync } from "node:fs";\nexport default JSON.parse(readFileSync(new URL("./edit/shot-plan.json", import.meta.url), "utf8"));\n`,
  );
  await writeFile(
    path.join(directory, "edit/shot-plan.json"),
    JSON.stringify({
      size: [1920, 1080],
      fps: 30,
      scenes: [
        { id: "opening", src: "scenes/opening.html", duration: 240, poses: { title: 0 }, props: { name: "Opening" } },
        { id: "closing", after: "opening", src: "scenes/closing.html", duration: 240, poses: { end: 0 }, props: { name: "Closing" } },
      ],
      audio: [],
    }, null, 2) + "\n",
  );
  await writeFile(
    path.join(directory, "page/styles.css"),
    `*{box-sizing:border-box;margin:0;padding:0}html,body{width:1920px;height:1080px;overflow:hidden;background:#f3f0e9;color:#243a31;font-family:Arial,sans-serif}.scene{width:1920px;height:1080px;padding:120px}h1{font-size:120px;line-height:1.05;letter-spacing:-5px;max-width:1300px}p{font-size:42px;margin-top:24px}.label{font-size:26px;letter-spacing:4px}.closing{background:#243a31;color:#f3f0e9}\n`,
  );
  await writeFile(
    path.join(directory, "scenes/opening.html"),
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="../page/styles.css"></head><body><section class="scene"><p class="label">CLEAN_VIDEO / CLIPPY</p><h1 id="main-title" data-name="Main title">${clean(name)}</h1><p id="subtitle" data-name="Subtitle">Select something. Tell Clippy what to change.</p></section></body></html>\n`,
  );
  await writeFile(
    path.join(directory, "scenes/closing.html"),
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="../page/styles.css"></head><body><section class="scene closing"><p class="label">MADE TOGETHER</p><h1 id="closing-title" data-name="Closing title">From an idea<br>to the next cut.</h1></section></body></html>\n`,
  );
  const project = await registerProject(directory, name);
  await refresh(project);
  return project;
}
export async function serveFile(file, request) {
  const info = await stat(file);
  const ext = path.extname(file).toLowerCase();
  const type =
    {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript",
      ".css": "text/css",
      ".json": "application/json",
      ".mp4": "video/mp4",
      ".webm": "video/webm",
      ".mp3": "audio/mpeg",
      ".m4a": "audio/mp4",
      ".ogg": "audio/ogg",
      ".webp": "image/webp",
      ".pdf": "application/pdf",
      ".wav": "audio/wav",
      ".flac": "audio/flac",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".svg": "image/svg+xml",
      ".woff2": "font/woff2",
      ".ttf": "font/ttf",
      ".otf": "font/otf",
      ".woff": "font/woff",
      ".md": "text/plain; charset=utf-8",
    }[ext] || "application/octet-stream";
  const headers = {
    "Content-Type": type,
    "Cache-Control": "no-cache",
    "Accept-Ranges": "bytes",
  };
  let start = 0,
    end = info.size - 1,
    status = 200;
  const range = request.headers.get("range");
  if (range) {
    const match = range.match(/^bytes=(\d*)-(\d*)$/);
    if (!match) return new Response(null, { status: 416 });
    if (match[1]) {
      start = Number(match[1]);
      end = match[2] ? Math.min(end, Number(match[2])) : end;
    } else {
      start = Math.max(0, info.size - Number(match[2]));
    }
    if (start > end || start < 0)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${info.size}` },
      });
    status = 206;
    headers["Content-Range"] = `bytes ${start}-${end}/${info.size}`;
  }
  headers["Content-Length"] = String(Math.max(0, end - start + 1));
  return new Response(
    request.method === "HEAD"
      ? null
      : Readable.toWeb(createReadStream(file, { start, end })),
    { status, headers },
  );
}
async function annotate(project, input) {
  await requireIdle(project);
  const current = input.checkpointId ? (await checkpointPreview(project, input.checkpointId)).info : await json(meta(project, "preview.json"));
  return message(project, {
    role: "comment",
    text: String(input.text || ""),
    selection: input.selection || null,
    strokes: input.strokes || [],
    drawing: input.drawing || null,
    references: await resolveReferences(project, input.references),
    recording: input.recording || null,
    recordingMedia: input.recordingMedia || null,
    visuals: input.visuals || [],
    attachments: input.attachments || [],
    tags: input.tags || [],
    anchor: input.anchor || "time",
    transcript: input.transcript || "",
    reviewMoments: input.reviewMoments || [],
    waveform: input.waveform || [],
    recordingDuration: input.recordingDuration || 0,
    replyTo: input.replyTo || null,
    revision: current?.revision,
    author: input.author || "You",
    resolved: false,
  });
}
async function dispatch(request) {
  try {
    const url = new URL(request.url);
    const bits = decodeURIComponent(url.pathname)
      .split("/")
      .filter(Boolean)
      .slice(2);
    const method = request.method;
    const input =
      method === "POST" || method === "PATCH"
        ? await request.json().catch(() => ({}))
        : {};
    if (bits[0] === "capabilities")
      return reply({
        apiVersion: 2,
        engine: engineName,
        engineVersion,
        catalog: await catalog(),
        agent: "Clippy",
        agentId: "clippy",
        editor: "clean_video",
        live: true,
        entry: "film.mjs",
        candidatePlan: true,
      });
    if (bits[0] === "engine" && bits[1]) {
      const rel = bits.slice(1).join("/");
      return serveFile(await safeFile(engineSrcDir, rel), request);
    }
    if (bits[0] === "bridge.js")
      return new Response(bridge, {
        headers: { "Content-Type": "text/javascript", "Cache-Control": "no-cache" },
      });
    if (bits[0] === "catalog") return reply(await catalog());
    if (bits[0] === "projects" && !bits[1]) {
      if (method === "GET") return reply(await summaries());
      if (method === "POST") {
        const project = input.directory
          ? await registerProject(path.resolve(input.directory), input.name)
          : await createProject(input.name || "Untitled film");
        const candidatePlan = input.candidatePlan;
        if (candidatePlan) {
          if (typeof candidatePlan.plan !== "string" || !/^[a-f0-9]{64}$/.test(candidatePlan.previousHash))
            throw new Error("Invalid candidate plan");
          const planFile = path.join(project.directory, "edit/shot-plan.json");
          if (await readFile(planFile, "utf8") !== candidatePlan.plan) {
            await applyChange(project, { text: "Open Cleantake candidate" }, async () => {
              if (createHash("sha256").update(await readFile(planFile)).digest("hex") !== candidatePlan.previousHash)
                throw Object.assign(new Error("The editor timeline changed; reopen the candidate"), { status: 409 });
              await atomic(planFile, candidatePlan.plan);
            }, { record: false });
          }
        }
        if (input.renderFile) await attachRender(project, input.renderFile, candidatePlan?.plan);
        return reply(project, 201);
      }
    }
    if (bits[0] === "shares") return await shareApi(bits.slice(1), request, input);
    if (bits[0] === "templates" && method === "GET") return reply(await allBriefTemplates());
    if (bits[0] !== "projects" || !bits[1])
      return reply({ error: "Not found" }, 404);
    const project = await getProject(bits[1]);
    const action = bits[2];
    if (action === "templates" && bits[3] && method === "GET") return serveFile(await templateFile(project, bits[3], bits.slice(4).join("/")), request);
    if (action === "templates" && method === "POST") return reply(await saveBriefTemplate(project, input), 201);
    if (action === "feedback-labels" && method === "POST") return reply(await suggestFeedbackLabels(input.text, { signal: request.signal }));
    if (action === "layer-names" && method === "POST") {
      if (input.action && input.action !== "rename") return reply({ error: "Unknown layer name action" }, 400);
      return reply(input.action === "rename" ? await renameLayer(project, input) : await generateLayerNames(project));
    }
    if (action === "workflows" && method === "POST") return reply(await saveWorkflows(project, input));
    if (action === "compare" && method === "POST") return reply(await compareVersions(project, input));
    if (action === "brief" && method === "POST") return reply(await saveBrief(project, input));
    if (action === "storyboard" && method === "GET") return reply(await readStoryboard(project));
    if (action === "storyboard" && method === "POST") return reply(await saveStoryboardSelection(project, input.selectedIds));
    if (action === "checkpoints" && bits.length === 5 && bits[4] === "changes" && method === "GET") return reply(await versionDiff(project, bits[3]));
    if (action === "checkpoints" && bits[4] === "files")
      return serveFile(
        await safeFile(
          meta(project, "checkpoints/" + bits[3] + "/source"),
          bits.slice(5).join("/"),
        ),
        request,
      );
    if (action === "checkpoints" && bits.length === 4) return reply((await checkpointPreview(project, bits[3])).info);
    if (!action) return reply(await state(project));
    if (action === "status") {
      await observe(project);
      return reply({ revision: (await stateRevision(project)).revision });
    }
    if (action === "read" && method === "POST") {
      await atomic(meta(project, "read.json"), { at: now() });
      return reply({ read: true });
    }
    if (action === "scrub-sheet") {
      const checkpointId = url.searchParams.get("checkpoint");
      if (!checkpointId) return reply({ error: "Version required" }, 400);
      const { info } = await checkpointPreview(project, checkpointId);
      const response = await serveFile(await versionScrubSheet(project, info, url.origin, checkpointId), request);
      response.headers.set("Cache-Control", "private, max-age=31536000, immutable");
      return response;
    }
    if (action === "thumbnail") {
      const checkpointId = url.searchParams.get("checkpoint");
      const preview = checkpointId ? (await checkpointPreview(project, checkpointId)).info : await refresh(project);
      return serveFile(
        await thumbnail(
          project,
          preview,
          Number(url.searchParams.get("start")) || 0,
          url.origin,
          checkpointId,
          url.searchParams.get("exact") === "1",
        ),
        request,
      );
    }
    if (action === "preview") {
      await refresh(project);
      const checkpointId = url.searchParams.get("checkpoint");
      if (checkpointId) {
        const { html } = await checkpointPreview(project, checkpointId);
        return new Response(withBridge(html, `/api/editor/projects/${project.id}/checkpoints/${checkpointId}/files/`), { headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
      return new Response(
        await readFile(meta(project, "preview.html"), "utf8"),
        {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
          },
        },
      );
    }
    if (action === "files") {
      const checkpointId = url.searchParams.get("checkpoint");
      const directory =
        checkpointId && /^[a-f0-9]{16}$/.test(checkpointId)
          ? meta(project, "checkpoints/" + checkpointId + "/source")
          : project.directory;
      return serveFile(
        await safeFile(directory, bits.slice(3).join("/")),
        request,
      );
    }
    if (action === "command" && method === "POST") { const result = await applyCommand(project, input); return reply(result, result.recovering ? 202 : 200); }
    if (action === "timeline" && method === "POST")
      return reply(await editTimeline(project, input));
    if (action === "run" && method === "POST") {
      const subtitles = subtitleOperation(input.text || "");
      if (subtitles && !subtitles.rest && (input.mode === undefined || input.mode === "edit") && !input.selection && !input.references?.length) {
        const result = await applyCommand(project, { ...subtitles.operation, revision: input.viewContext?.revision, references: input.references, request: input.text });
        return reply(result, result.recovering ? 202 : 200);
      }
      return reply(await startRun(project, input), 202);
    }
    if (action === "cancel" && method === "POST")
      return reply(await cancelRun(project));
    if (action === "steer" && method === "POST")
      return reply(await steer(project, input.text, input.references, input.viewContext));
    if (action === "comments" && method === "POST")
      return reply(await annotate(project, input), 201);
    if (action === "resolve" && method === "POST") {
      await requireIdle(project);
      return reply(
        await message(project, {
          role: "resolution",
          commentId: input.id,
          resolved: input.resolved !== false,
        }),
      );
    }
    if (action === "restore" && method === "POST")
      return reply(await restore(project, input.id));
    if (action === "chat-undo" && method === "POST") return reply(await undoChatTurn(project, input.id));
    if (action === "chat-redo" && method === "POST") return reply(await redoChatTurn(project));
    if (action === "upload" && method === "PUT") {
      const name = path.basename(url.searchParams.get("name") || "upload");
      const destination = path.join(project.directory, "assets", uid() + "-" + name);
      const bytes = Buffer.from(await request.arrayBuffer());
      await applyChange(project, { kind: "upload", text: `Add ${name}` }, async () => {
        await mkdir(path.dirname(destination), { recursive: true });
        await writeFile(destination, bytes);
      }, { record: false, protect: false });
      return reply({ path: path.relative(project.directory, destination) });
    }
    if (action === "assets" && bits[3] === "replace" && method === "PUT") {
      const file = await safeFile(project.directory, url.searchParams.get("path") || "");
      const name = url.searchParams.get("name") || "";
      if (path.extname(name).toLowerCase() !== path.extname(file).toLowerCase()) throw Object.assign(new Error(`Replace ${path.basename(file)} with a ${path.extname(file)} file so existing references keep working.`), { status: 400 });
      const bytes = Buffer.from(await request.arrayBuffer());
      await applyChange(project, { kind: "asset", text: `Replace ${path.basename(file)}` }, () => writeFile(file, bytes), { record: false, protect: false });
      return reply({ path: path.relative(project.directory, file) });
    }
    if (action === "assets" && bits[3] === "delete" && method === "POST") {
      const file = await safeFile(project.directory, String(input.path || ""));
      const asset = (await refresh(project)).assets?.find((item) => item.path === path.relative(project.directory, file));
      if (!asset) throw Object.assign(new Error("This file is not a project asset."), { status: 404 });
      if (asset.usedBy.length) throw Object.assign(new Error(`${asset.name} is still used by ${asset.usedBy.join(", ")}. Remove it from the video first.`), { status: 409 });
      await applyChange(project, { kind: "asset", text: `Delete ${asset.name}` }, () => rm(file), { record: false, protect: false });
      return reply({ deleted: asset.path });
    }
    if (action === "recording" && method === "PUT") {
      await requireIdle(project);
      const extension = path.extname(url.searchParams.get("name") || "feedback.webm").toLowerCase();
      const allowed = [".webm", ".mp4", ".m4a", ".wav", ".mp3", ".ogg", ".flac", ".png", ".jpg", ".jpeg", ".webp", ".pdf"];
      const name = "recording-" + uid() + (allowed.includes(extension) ? extension : ".bin");
      await mkdir(meta(project, "recordings"), { recursive: true });
      await writeFile(
        meta(project, "recordings/" + name),
        Buffer.from(await request.arrayBuffer()),
      );
      let transcript = "",
        warning = "";
      try {
        if (url.searchParams.get("transcribe") !== "0") transcript = await transcribe(meta(project, "recordings/" + name));
      } catch {
        warning =
          "Audio saved, but transcription is unavailable on this machine.";
      }
      return reply({ path: name, transcript, warning });
    }
    if (action === "recordings")
      return serveFile(
        await safeFile(meta(project, "recordings"), bits[3]),
        request,
      );
    if (action === "export" && method === "POST")
      return reply(
        await startRun(project, {
          kind: "export",
          text: "Export current version",
        }),
        202,
      );
    if (action === "waveform") {
      const asset = url.searchParams.get("asset");
      const checkpointId = url.searchParams.get("checkpoint");
      if (checkpointId && !/^[a-f0-9]{16}$/.test(checkpointId)) throw new Error("Invalid version");
      const file = await safeFile(checkpointId ? meta(project, "checkpoints/" + checkpointId + "/source") : project.directory, asset);
      const offset = Number(url.searchParams.get("start") || 0);
      const duration = Number(url.searchParams.get("duration") || 0);
      if (!Number.isFinite(offset) || offset < 0 || !Number.isFinite(duration) || duration < 0)
        throw new Error("Invalid waveform window");
      const key = createHash("sha256")
        .update(file + String((await stat(file)).mtimeMs) + `:${offset}:${duration}`)
        .digest("hex");
      const output = meta(project, "waveforms/" + key + ".png");
      if (!existsSync(output)) {
        await mkdir(path.dirname(output), { recursive: true });
        await new Promise((resolve, reject) => {
          const child = spawn(
            "ffmpeg",
            [
              "-v",
              "error",
              "-y",
              "-ss",
              String(offset),
              ...(duration ? ["-t", String(duration)] : []),
              "-i",
              file,
              "-filter_complex",
              "showwavespic=s=900x80:colors=0xc4cbff",
              "-frames:v",
              "1",
              output,
            ],
            { stdio: "ignore" },
          );
          child.on("error", reject);
          child.on("close", (code) =>
            code ? reject(new Error("Waveform unavailable")) : resolve(),
          );
        });
      }
      return serveFile(output, request);
    }
    if (action === "download") {
      const output = await json(meta(project, "export.json"));
      if (!output) throw new Error("Export a video first");
      const current = await json(meta(project, "current.json"));
      if (
        output.checkpointId !== current?.id || current?.signature !== await signature(project)
      )
        throw new Error("The project changed. Export this version first.");
      const response = await serveFile(output.file, request);
      response.headers.set(
        "Content-Disposition",
        `attachment; filename="${project.name.replace(/[^a-z0-9-]/gi, "-")}.mp4"`,
      );
      return response;
    }
    if (action === "clipboard" && method === "POST") {
      await requireIdle(project);
      const output = await json(meta(project, "export.json"));
      if (!output) throw new Error("Export a video first");
      const current = await json(meta(project, "current.json"));
      if (
        output.checkpointId !== current?.id || current?.signature !== await signature(project)
      )
        throw new Error("The project changed. Export this version first.");
      await copyVideo(output.file);
      return reply({ copied: true });
    }
    if (action === "shares" && method === "POST") {
      await requireIdle(project);
      const current = await json(meta(project, "current.json"));
      const pinnedId = input.pinned ? input.checkpointId || current.id : null;
      if (pinnedId && !(await checkpoints(project)).some((version) => version.id === pinnedId)) throw new Error("The selected version is no longer available.");
      const expiration = input.expiresAt ? new Date(input.expiresAt) : null;
      if (expiration && (!Number.isFinite(expiration.getTime()) || expiration.getTime() <= Date.now())) throw new Error("Choose an expiration in the future.");
      const link = await saveShare(project, { checkpointId: pinnedId, access: input.access === "view" ? "view" : "comment", expiresAt: expiration?.toISOString() || null, password: input.password || "" });
      const id = link.id;
      return reply({ id, url: "/review/" + id });
    }
    if (action === "revoke" && method === "POST") {
      await requireIdle(project);
      const current = await activeShare(input.id);
      if (current.project.id !== project.id) throw new Error("Link does not belong to this project");
      await saveShare(project, { ...current.link, revokedAt: now() });
      return reply({ revoked: true });
    }
    return reply({ error: "Not found" }, 404);
  } catch (error) {
    return reply({ error: String(error.message) }, error.status || 400);
  }
}
async function shareApi(bits, request, input) {
  const id = bits[0];
  const { project, link } = await activeShare(id);
  if (bits[1] === "unlock") {
    const session = unlockShare(link, input.password);
    return new Response("{}", { headers: { "Content-Type": "application/json", "Set-Cookie": `${shareCookie(id)}=${session}; HttpOnly; SameSite=Strict; Path=/api/; Max-Age=28800` } });
  }
  try { checkShareSession(link, request); }
  catch (error) { return reply({ error: error.message, locked: true }, error.status); }
  const current = await json(meta(project, "current.json"));
  const checkpointId = link.checkpointId || current.id;
  if (bits[1] === "preview") {
    const html = withBridge((await checkpointPreview(project, checkpointId)).html, "/api/editor/shares/" + id + "/files/");
    return new Response(html, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  if (bits[1] === "files")
    return serveFile(
      await safeFile(
        meta(project, "checkpoints/" + checkpointId + "/source"),
        bits.slice(2).join("/"),
      ),
      request,
    );
  if (bits[1] === "comments" && request.method === "POST") {
    if (link.access !== "comment")
      return reply({ error: "This link is view-only" }, 403);
    await requireIdle(project);
    const text = String(input.text || "").trim();
    const time = Number(input.timestamp || 0);
    const end = input.endTimestamp === undefined ? undefined : Number(input.endTimestamp);
    const info = (await checkpointPreview(project, checkpointId)).info;
    if (!text) throw new Error("Write feedback first");
    if (!Number.isFinite(time) || time < 0 || time > info.duration || end !== undefined && (!Number.isFinite(end) || end < time || end > info.duration)) throw new Error("Choose a valid feedback range");
    const parent = input.replyTo && (await messages(project)).find((entry) => entry.id === input.replyTo && entry.role === "comment");
    if (input.replyTo && !parent) throw new Error("Reply target not found");
    return reply(await message(project, { role: "comment", author: String(input.author || "Guest").slice(0, 80), text,
      selection: parent?.selection || input.selection || { name: project.name, time, ...(end === undefined ? {} : { end }) },
      replyTo: parent?.id || null, revision: checkpointId }));
  }
  const { info } = await checkpointPreview(project, checkpointId);
  return reply({
    project: { name: project.name, id: project.id },
    checkpointId,
    duration: info.duration, width: info.width, height: info.height,
    access: link.access,
    messages: (await messages(project)).filter(
      (m) =>
        m.role === "comment" &&
        (m.revision === checkpointId ||
          m.revision === current.signature?.slice(0, 12)),
    ),
  });
}

export async function api(request) {
  const response = await dispatch(request);
  if (["POST", "PATCH", "PUT", "DELETE"].includes(request.method) && response.ok) {
    const id = new URL(request.url).pathname.match(/\/api\/editor\/projects\/([a-f0-9]{16})(?:\/|$)/)?.[1];
    if (id) await publishState(await getProject(id), true);
  }
  return response;
}
