import { readFile } from "node:fs/promises";
import path from "node:path";
import { atomic, loadEngineModules } from "./storage.mjs";
import { refresh } from "./preview.mjs";

function failure(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

export async function mutateTimeline(project, input) {
  const { start, duration, track } = input;
  if (input.operation && !["move", "trim"].includes(input.operation)) throw failure("Unknown timeline operation.");
  if (!Number.isFinite(start) || start < 0 || !Number.isFinite(duration) || duration < 1 / 30 - 0.000001 || !Number.isInteger(track) || track < 0)
    throw failure("Use a valid start, duration and layer.");

  const preview = await refresh(project);
  if (preview.error || preview.revision !== input.revision)
    throw failure("The project changed. Try the timeline edit again.", 409);

  const planFile = path.join(project.directory, "edit/shot-plan.json");
  const rawPlan = JSON.parse(await readFile(planFile, "utf8"));
  const { compile } = await loadEngineModules();
  const compiled = compile(rawPlan);
  const fps = compiled.rate[0] / compiled.rate[1];
  const toFrames = (sec) => Math.max(1, Math.round(sec * fps));

  const element = preview.elements?.find((item) => item.id === input.id);
  const sceneMatch = preview.scenes?.find((item) => item.id === input.id || `scene:${item.id}` === input.id);

  if (element?.tag === "audio" && Number.isInteger(element.audioIndex)) {
    const clip = rawPlan.audio?.[element.audioIndex];
    if (!clip) throw failure("This audio clip is no longer in edit/shot-plan.json.", 409);
    const prevStartFrames = Math.round(element.start * fps);
    const nextStartFrames = Math.max(0, Math.round(start * fps));
    delete clip.scene;
    clip.at = nextStartFrames;
    clip.duration = toFrames(duration);
    if (input.operation === "trim") {
      const nextTrim = (clip.trim || 0) + (nextStartFrames - prevStartFrames);
      if (nextTrim < 0) throw failure("The clip cannot extend before its source begins.");
      clip.trim = nextTrim;
    }
    await atomic(planFile, JSON.stringify(rawPlan, null, 2) + "\n");
    return;
  }

  const targetSceneId = sceneMatch?.id || element?.sceneId;
  const sceneIdx = rawPlan.scenes?.findIndex((s) => s.id === targetSceneId);
  if (sceneIdx === undefined || sceneIdx < 0)
    throw failure("This clip is no longer in edit/shot-plan.json.", 409);

  const scene = rawPlan.scenes[sceneIdx];
  delete scene.after;
  delete scene.overlap;
  scene.at = Math.max(0, Math.round(start * fps));
  scene.duration = toFrames(duration);
  await atomic(planFile, JSON.stringify(rawPlan, null, 2) + "\n");
}

export async function editTimeline(project, input) {
  const { applyCommand } = await import("./commands.mjs");
  return applyCommand(project, {
    type: input.operation === "trim" ? "clip.trim" : "clip.move",
    targetId: input.id,
    revision: input.revision,
    start: input.start,
    duration: input.duration,
    track: input.track,
    layerType: input.layerType,
  });
}
