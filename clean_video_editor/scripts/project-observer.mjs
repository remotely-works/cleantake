import "./environment.mjs";
import { listProjects, busy, json, meta, registerProject } from "../lib/editor/storage.mjs";
import { recover } from "../lib/editor/runs.mjs";
import { refresh } from "../lib/editor/preview.mjs";
const failures = new Map();
let stopped = false;
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => { stopped = true; });
while (!stopped) {
  for (const project of (await listProjects()).filter((item) => !item.deletedAt)) {
    try {
      await recover(project);
      const preview = await refresh(project);
      const current = await json(meta(project, "current.json"));
      if (!preview.error && !await busy(project) && current?.signature !== preview.sourceHash) await registerProject(project.directory, project.name);
      failures.delete(project.id);
    } catch (error) {
      if (failures.get(project.id) !== error.message) console.error(`Project ${project.id}: ${error.message}`);
      failures.set(project.id, error.message);
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
