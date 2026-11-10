import { applyChange } from "./changes.mjs";
import { json, atomic, meta, uid } from "./storage.mjs";

export const builtinCommands = ["trim", "compare", "workflows", "subtitles", "brief", "brand"];
export async function projectWorkflows(project) {
  return await json(meta(project, "workflows.json"), { revision: null, items: [] });
}
export async function saveWorkflows(project, input) {
  return applyChange(project, { kind: "workflows", text: "/workflows update saved workflows" }, async () => {
    const current = await projectWorkflows(project);
    if (input.revision !== current.revision) throw new Error("Workflows changed. Reopen them and try again.");
    if (!Array.isArray(input.items) || input.items.length > 50) throw new Error("Invalid workflows");
    const names = new Set();
    const items = input.items.map((item) => {
      const name = String(item.name || "").trim().toLowerCase();
      const instructions = String(item.instructions || "").trim();
      if (!/^[a-z][a-z0-9-]{0,39}$/.test(name) || builtinCommands.includes(name) || names.has(name)) throw new Error("Use a unique slash command name, such as product-launch.");
      if (!instructions || instructions.length > 16000) throw new Error("Add workflow instructions (up to 16,000 characters).");
      names.add(name);
      return { name, instructions };
    });
    const saved = { revision: uid(), items };
    await atomic(meta(project, "workflows.json"), saved);
    return saved;
  });
}
