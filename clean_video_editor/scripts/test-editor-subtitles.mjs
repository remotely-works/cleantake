import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { createProject, state } from "../lib/editor/api.mjs";
import { setSubtitleVisibility } from "../lib/editor/subtitles.mjs";
import { acquire, release, atomic, listProjects, registry, uid } from "../lib/editor/storage.mjs";
const project = await createProject("Subtitle source test");
const source = path.join(project.directory, "index.html");
const lock = { id: uid(), status: "working", pid: process.pid };
await acquire(project, lock);
const inactive = '<div data-track-kind="captions">An unused candidate</div>';
try {
  const html = await readFile(source, "utf8");
  await writeFile(source, html.replace('</main>', '<div id="captions" data-composition-id="captions" data-composition-src="captions.html" data-track-kind="captions" data-start="0" data-duration="16" data-track-index="4" data-width="1920" data-height="1080"></div></main>'));
  await writeFile(path.join(project.directory, "captions.html"), '<template><style>#caption-root{position:absolute;inset:0}</style><div id="caption-root" data-composition-id="captions" data-width="1920" data-height="1080" data-track-kind="captions"><p id="spoken-caption" class="clip" data-start="0" data-duration="16" data-track-index="5">Spoken words</p></div><script>window.__timelines.captions=gsap.timeline({paused:true});</script></template>');
  await writeFile(path.join(project.directory, "unused.html"), inactive);
} finally { await release(project, { ...lock, status: "completed" }); }
try {
  const initial = await state(project);
  assert.equal(initial.preview.error, null);
  assert(initial.preview.subtitles.length > 0);
  await setSubtitleVisibility(project, { revision: initial.preview.revision, enabled: false });
  const hidden = await state(project);
  assert(hidden.preview.subtitles.every((track) => !track.enabled));
  assert((await readFile(source, "utf8")).includes("data-hidden"));
  assert((await readFile(path.join(project.directory, "captions.html"), "utf8")).includes("data-hidden"));
  assert.equal(await readFile(path.join(project.directory, "unused.html"), "utf8"), inactive);
  await assert.rejects(setSubtitleVisibility(project, { revision: initial.preview.revision, enabled: true }), /video changed/);
  await setSubtitleVisibility(project, { revision: hidden.preview.revision, enabled: true });
  const visible = await state(project);
  assert(visible.preview.subtitles.every((track) => track.enabled));
  assert(!(await readFile(source, "utf8")).includes("data-hidden"));
  assert(!(await readFile(path.join(project.directory, "captions.html"), "utf8")).includes("data-hidden"));
  assert.equal(visible.preview.elements.find((item) => item.name === "Subtitle").text, initial.preview.elements.find((item) => item.name === "Subtitle").text);
  console.log("PASS native caption visibility, imported source traversal, inactive-candidate preservation, stale-revision rejection and decorative-text preservation");
} finally { await rm(project.directory, { recursive: true, force: true }); await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id)); }
