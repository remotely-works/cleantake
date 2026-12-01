import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { createProject, state } from "../lib/editor/api.mjs";
import { projectBrief, saveBrief, validateChoices, briefInstructions } from "../lib/editor/brief.mjs";
import { acquire, release, checkpoint, atomic, listProjects, registry, uid, message } from "../lib/editor/storage.mjs";

const project = await createProject("Protected title");
const source = path.join(project.directory, "scenes/opening.html");
const planFile = path.join(project.directory, "edit/shot-plan.json");
let original = await readFile(source, "utf8");
const originalPlan = await readFile(planFile, "utf8");
const seed = { id: uid(), status: "working", pid: process.pid };
await acquire(project, seed);
try {
  await writeFile(path.join(project.directory, "assets/logo.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>');
  original = original.replace('</section>', '<img id="brand-mark" data-name="Brand mark" src="../assets/logo.svg"></section>');
  await writeFile(source, original);
} finally { await release(project, { ...seed, status: "completed" }); }
try {
  let brief = await projectBrief(project);
  assert.deepEqual(brief, { revision: null, text: "", brand: "", choices: [] });
  brief = await saveBrief(project, { revision: brief.revision, action: "brief", text: "A short walkthrough for developers." });
  brief = await saveBrief(project, { revision: brief.revision, action: "brand", text: "Calm, precise, warm neutrals and a restrained lilac accent." });
  assert(briefInstructions(brief).includes(brief.brand));
  await assert.rejects(saveBrief(project, { revision: null, action: "brief", text: "Stale" }), /brief changed/);
  brief = await saveBrief(project, { revision: brief.revision, action: "choice", choice: { text: "Keep 16:9", property: "aspectRatio" } });
  assert.equal(brief.choices[0].value, "16:9");
  const preview = (await state(project)).preview;
  const title = preview.elements.find((item) => item.name === "Main title");
  brief = await saveBrief(project, { revision: brief.revision, action: "choice", choice: { text: "Preserve the opening headline", scope: { kind: "layer", id: title.id }, property: "text" } });
  assert.equal(brief.choices[1].value, "Protected title");
  brief = await saveBrief(project, { revision: brief.revision, action: "choice", choice: { ...brief.choices[1], text: "Keep the exact opening words" } });
  assert.equal(brief.choices[1].value, "Protected title");
  const image = (await state(project)).preview.elements.find((item) => item.name === "Brand mark");
  brief = await saveBrief(project, { revision: brief.revision, action: "choice", choice: { text: "Keep the original logo", scope: { kind: "layer", id: image.id }, property: "mediaSource" } });
  assert(brief.choices[2].value.hash);
  assert.equal(await readFile(source, "utf8"), original);
  assert.deepEqual(await validateChoices(project, brief), []);
  const run = { id: uid(), status: "working", pid: process.pid };
  await acquire(project, run);
  try {
    await assert.rejects(saveBrief(project, { revision: brief.revision, action: "brief", text: "Locked" }), /already working/);
    const version = await checkpoint(project, "Policy snapshot");
    assert.deepEqual(version.projectState["brief.json"], brief);
    await writeFile(source, original.replace(">Protected title<", ">Changed<"));
    const portrait = JSON.parse(originalPlan);
    portrait.size = [1080, 1920];
    await writeFile(planFile, JSON.stringify(portrait, null, 2) + "\n");
    const conflicts = await validateChoices(project, brief);
    assert.equal(conflicts.length, 2);
    assert.deepEqual(new Set(conflicts.map((item) => item.choiceId)), new Set(brief.choices.filter((item) => item.property !== "mediaSource").map((item) => item.id)));
    await writeFile(source, original);
    const hd = JSON.parse(originalPlan);
    hd.size = [1280, 720];
    await writeFile(planFile, JSON.stringify(hd, null, 2) + "\n");
    assert.deepEqual(await validateChoices(project, brief), []);
    await writeFile(planFile, originalPlan);
    const media = path.join(project.directory, "assets/logo.svg");
    const originalMedia = await readFile(media, "utf8");
    await writeFile(media, originalMedia.replace("red", "blue"));
    const mediaConflicts = await validateChoices(project, brief);
    assert.equal(mediaConflicts.length, 1);
    assert.equal(mediaConflicts[0].choiceId, brief.choices[2].id);
    await writeFile(media, originalMedia);
  } finally { await release(project, { ...run, status: "completed" }); }
  brief = await saveBrief(project, { revision: brief.revision, action: "delete", id: brief.choices[1].id });
  assert.equal(brief.choices.length, 2);
  await assert.rejects(saveBrief(project, { revision: brief.revision, action: "choice", choice: { text: "Invalid", property: "anything" } }), /Unknown protected/);
  assert.deepEqual(await projectBrief(project), brief);
  const proposalRun = { id: uid(), status: "working", pid: process.pid };
  await acquire(project, proposalRun);
  let proposal;
  try {
    proposal = await message(project, { role: "assistant", guidanceProposal: { kind: "brief", text: "A clearer walkthrough for first-time viewers.", revision: brief.revision, choices: [{ text: "Keep captions synchronized.", property: "instruction" }] } });
  } finally { await release(project, { ...proposalRun, status: "completed" }); }
  const oldChoices = brief.choices;
  brief = await saveBrief(project, { revision: brief.revision, action: "proposal", proposalId: proposal.id });
  assert.equal(brief.text, "A clearer walkthrough for first-time viewers.");
  assert.deepEqual(brief.choices.slice(0, oldChoices.length), oldChoices);
  assert.equal(brief.choices.at(-1).text, "Keep captions synchronized.");
  await assert.rejects(saveBrief(project, { revision: brief.revision, action: "proposal", proposalId: proposal.id }), /already been applied/);
  console.log("PASS durable brief, brand guidance and choices, stale-write rejection, writer lock, exact text, aspect-ratio and media-content protection, editable descriptions, deletion and per-version policy snapshots");
} finally {
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
