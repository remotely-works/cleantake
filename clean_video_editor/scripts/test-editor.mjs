import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseGsapScriptAcorn } from "@hyperframes/parsers/gsap-parser-acorn";
import { api, createProject, state } from "../lib/editor/api.mjs";
import {
  registry,
  atomic,
  acquire,
  release,
  now,
  uid,
  checkpoint,
  listProjects,
  safeFile,
} from "../lib/editor/storage.mjs";
import { recover } from "../lib/editor/runs.mjs";
import { refresh } from "../lib/editor/preview.mjs";
const made = [];
let checks = 0;
const pass = (name) => {
  checks++;
  console.log("PASS " + name);
};
async function request(project, action = "", body, method) {
  const r = await api(
    new Request(
      "http://localhost/api/editor/projects/" +
        project.id +
        (action ? "/" + action : ""),
      {
        method: method || (body ? "POST" : "GET"),
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      },
    ),
  );
  return { status: r.status, data: await r.json() };
}
try {
  const p = await createProject("Editor integration " + uid());
  made.push(p);
  const initial = await state(p);
  assert.equal(initial.project.engineVersion, "0.9.23");
  assert.equal(initial.preview.scenes.length, 2);
  assert(initial.preview.elements.some((e) => e.name === "Main title"));
  pass("shared pinned project and real compiled scene/layer metadata");
  const original = await readFile(path.join(p.directory, "index.html"), "utf8");
  const title = initial.preview.elements.find((element) => element.name === "Main title");
  const change = { id: title.id, revision: initial.preview.revision, start: 1, duration: 6, track: 2 };
  const rejectedLayer = await request(p, "timeline", { ...change, track: 99 });
  assert.equal(rejectedLayer.status, 400);
  assert.match(rejectedLayer.data.error, /Ask Clippy/);
  const moved = await request(p, "timeline", change);
  assert.equal(moved.status, 200, JSON.stringify(moved.data));
  const afterMove = await state(p);
  const edited = afterMove.preview.elements.find((element) => element.name === "Main title");
  assert.equal(edited.id, title.id);
  assert.equal(edited.start, 1);
  assert.equal(edited.duration, 6);
  assert.equal(edited.track, 2);
  const editedHtml = await readFile(path.join(p.directory, "index.html"), "utf8");
  const animations = [...editedHtml.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].flatMap((match) => parseGsapScriptAcorn(match[1]).animations);
  assert.equal(animations.find((animation) => animation.targetSelector === "#main-title").position, 1);
  assert(afterMove.checkpoints.length > initial.checkpoints.length);
  assert.equal((await request(p, "timeline", change)).status, 409);
  assert.equal((await request(p, "timeline", { ...change, revision: afterMove.preview.revision, start: 7 })).status, 400);
  assert.equal((await request(p, "timeline", { ...change, revision: afterMove.preview.revision, track: -1 })).status, 400);
  await request(p, "restore", { id: initial.current.id });
  await state(p);
  pass("timeline changes persist source timing and layers, preserve identity and history, and reject stale or invalid writes");
  const base = initial.current;
  const comment = await request(p, "comments", {
    text: "@Maya give this title more room",
    selection: {
      name: "Main title",
      id: initial.preview.elements[0].id,
      time: 2,
      end: 4,
    },
    strokes: [
      {
        color: "#f00",
        points: [
          { x: 0.2, y: 0.3 },
          { x: 0.4, y: 0.3 },
        ],
      },
    ],
  });
  assert.equal(comment.status, 201);
  assert.equal(comment.data.revision, (await state(p)).preview.revision);
  assert.equal(comment.data.strokes.length, 1);
  pass("versioned layer/range feedback and drawings persist");
  const run = {
    id: uid(),
    status: "working",
    pid: process.pid,
    at: now(),
    checkpointId: base.id,
  };
  await acquire(p, run);
  await assert.rejects(acquire(p, run));
  assert.equal((await request(p, "comments", { text: "blocked" })).status, 423);
  assert.equal((await request(p, "shares", {})).status, 423);
  assert.equal((await request(p, "timeline", change)).status, 423);
  assert.equal((await request(p, "restore", { id: base.id })).status, 423);
  assert.equal(
    (await request(p, "steer", { text: "Keep the soundtrack" })).status,
    200,
  );
  pass(
    "single writer locks comments, sharing and restore while allowing steering",
  );
  await writeFile(
    path.join(p.directory, "index.html"),
    original.replace(
      "Select something. Tell Clippy what to change.",
      "The live edit is visible now.",
    ),
  );
  const live = await refresh(p);
  assert.notEqual(live.revision, initial.preview.revision);
  assert(live.elements.some((e) => e.text === "The live edit is visible now."));
  await writeFile(path.join(p.directory, "index.html"), "<html>invalid");
  const invalid = await refresh(p);
  assert(invalid.error);
  assert.equal(invalid.revision, live.revision);
  pass("live coherent source refresh and last-valid-preview preservation");
  await release(p, { ...run, status: "completed" });
  await request(p, "restore", { id: base.id });
  assert(
    (await readFile(path.join(p.directory, "index.html"), "utf8")).includes(
      "Select something.",
    ),
  );
  assert((await state(p)).checkpoints.length >= 2);
  pass("restoration preserves version history");
  await assert.rejects(safeFile(p.directory, "../package.json"));
  await assert.rejects(safeFile(p.directory, ".clean-video/run.json"));
  pass("project media routes reject traversal and private files");
  const share = await request(p, "shares", {
    access: "comment",
    password: "private-pass",
    pinned: true,
  });
  const token = share.data.id;
  let response = await api(
    new Request("http://localhost/api/editor/shares/" + token),
  );
  assert.equal(response.status, 401);
  response = await api(
    new Request("http://localhost/api/editor/shares/" + token + "/unlock", {
      method: "POST",
      body: JSON.stringify({ password: "private-pass" }),
    }),
  );
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie").split(";")[0];
  response = await api(
    new Request("http://localhost/api/editor/shares/" + token, {
      headers: { cookie },
    }),
  );
  assert.equal(response.status, 200);
  const shared = await response.json();
  assert.equal(shared.checkpointId, (await state(p)).current.id);
  await request(p, "revoke", { id: token });
  assert.equal(
    (
      await api(
        new Request("http://localhost/api/editor/shares/" + token, {
          headers: { cookie },
        }),
      )
    ).status,
    410,
  );
  pass("independent pinned links, passphrases and revocation");
  const wav = path.join(p.directory, "assets/wave.wav");
  const audio = spawnSync("ffmpeg", [
    "-v",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=1",
    wav,
  ]);
  assert.equal(audio.status, 0);
  const beforeAudio = await readFile(path.join(p.directory, "index.html"), "utf8");
  await writeFile(path.join(p.directory, "index.html"), beforeAudio.replace("</main>", '<audio id="test-audio" src="assets/wave.wav" data-start="0" data-duration="1" data-track-index="3"></audio></main>'));
  await refresh(p);
  const withAudio = await state(p);
  const audioClip = withAudio.preview.elements.find((element) => element.sourceId === "test-audio");
  const trimmed = await request(p, "timeline", { id: audioClip.id, revision: withAudio.preview.revision, start: 0.25, duration: 0.5, track: 3, operation: "trim" });
  assert.equal(trimmed.status, 200, JSON.stringify(trimmed.data));
  const trimmedState = await state(p);
  const trimmedAudio = trimmedState.preview.elements.find((element) => element.sourceId === "test-audio");
  assert.equal(trimmedAudio.mediaStart, 0.25);
  const movedAudio = await request(p, "timeline", { id: trimmedAudio.id, revision: trimmedState.preview.revision, start: 0.5, duration: 0.5, track: 3, operation: "move" });
  assert.equal(movedAudio.status, 200);
  assert.equal((await state(p)).preview.elements.find((element) => element.sourceId === "test-audio").mediaStart, 0.25);
  pass("audio trimming sets the source in-point and moving preserves it");
  const wave = await api(
    new Request(
      "http://localhost/api/editor/projects/" +
        p.id +
        "/waveform?asset=assets/wave.wav",
    ),
  );
  assert.equal(wave.status, 200);
  assert.equal(wave.headers.get("content-type"), "image/png");
  pass("waveform generated from actual audio");
  await acquire(p, { ...run, pid: 999999, at: "2000-01-01T00:00:00Z" });
  await writeFile(path.join(p.directory, "index.html"), "broken");
  await recover(p);
  const recovered = await state(p);
  assert.equal(recovered.busy, false);
  assert.equal(recovered.run.status, "interrupted");
  assert(!recovered.preview.error);
  pass("orphaned worker recovery restores checkpoint and releases lock");
  const caps = await api(
    new Request("http://localhost/api/editor/capabilities"),
  );
  const value = await caps.json();
  assert.equal(Object.values(value.catalog.categories).flat().length, 104);
  assert.equal(value.editor, "clean_video");
  assert.equal(value.agent, "Clippy");
  assert.equal(value.agentId, "clippy");
  pass("curated catalog and runtime capabilities");
  const rendered = path.join(p.directory, "out/completed.mp4");
  await mkdir(path.dirname(rendered), { recursive: true });
  assert.equal(
    spawnSync("ffmpeg", [
      "-v", "error", "-y", "-f", "lavfi", "-i",
      "color=c=black:s=32x32:d=180", "-c:v", "libx264", rendered,
    ]).status,
    0,
  );
  const beforeImport = (await state(p)).current.id;
  const liveEntry = await readFile(path.join(p.directory, "index.html"), "utf8");
  const mismatch = await api(new Request("http://localhost/api/editor/projects", {
    method: "POST", body: JSON.stringify({ directory: p.directory, renderFile: "out/completed.mp4" }),
  }));
  assert.equal(mismatch.status, 400);
  assert.match((await mismatch.json()).error, /render duration/);
  const selected = original.replace(/data-duration="[^"]+"/, 'data-duration="180"').replace("Select something.", "Imported update.");
  const candidateEntry = { html: selected, previousHash: createHash("sha256").update(liveEntry).digest("hex") };
  const imported = await api(new Request("http://localhost/api/editor/projects", {
    method: "POST",
    body: JSON.stringify({ directory: p.directory, candidateEntry, renderFile: "out/completed.mp4" }),
  }));
  assert.equal(imported.status, 201);
  const importedState = await state(p);
  assert.notEqual(importedState.current.id, beforeImport);
  assert.equal(importedState.preview.duration, 180);
  assert.equal(await readFile(path.join(p.directory, "index.html"), "utf8"), selected);
  const repeat = await api(new Request("http://localhost/api/editor/projects", {
    method: "POST", body: JSON.stringify({ directory: p.directory, candidateEntry, renderFile: "out/completed.mp4" }),
  }));
  assert.equal(repeat.status, 201);
  assert.equal((await state(p)).current.id, importedState.current.id);
  assert.equal(importedState.export.checkpointId, importedState.current.id);
  const download = await api(new Request("http://localhost/api/editor/projects/" + p.id + "/download"));
  assert.equal(download.status, 200);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), await readFile(rendered));
  await writeFile(path.join(p.directory, "index.html"), original.replace("Select something.", "Changed after export."));
  const stale = await api(new Request("http://localhost/api/editor/projects", {
    method: "POST", body: JSON.stringify({ directory: p.directory, candidateEntry, renderFile: "out/completed.mp4" }),
  }));
  assert.equal(stale.status, 409);
  assert.match(await readFile(path.join(p.directory, "index.html"), "utf8"), /Changed after export/);
  assert.equal((await request(p, "download")).status, 400);
  assert.equal((await request(p, "clipboard", {})).status, 400);
  await checkpoint(p, "Later version");
  assert.equal((await request(p, "download")).status, 400);
  pass("external project updates checkpoint and attach a completed render without stale downloads");
  console.log(checks + " editor integration groups passed");
} finally {
  for (const p of made) await rm(p.directory, { recursive: true, force: true });
  await atomic(
    path.join(registry, "projects.json"),
    (await listProjects()).filter((p) => !made.some((m) => m.id === p.id)),
  );
}
