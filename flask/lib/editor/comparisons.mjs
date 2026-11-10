import { acquire, release, checkpoints, json, meta, message, uid, now } from "./storage.mjs";

export async function compareVersions(project, input) {
  const run = { id: uid(), kind: "compare", status: "working", at: now(), pid: process.pid };
  await acquire(project, run);
  try {
    const versions = await checkpoints(project);
    const tagged = (input.references || []).filter((ref) => ref.kind === "version").map((ref) => ref.id);
    const current = (await json(meta(project, "current.json")))?.id;
    const ids = input.ids || (tagged.length >= 2 ? tagged.slice(0, 2) : tagged.length ? [tagged[0], current] : [versions[1]?.id, current]);
    if (ids.length !== 2 || ids[0] === ids[1] || ids.some((id) => !versions.some((version) => version.id === id))) throw new Error("Choose two different saved versions with @v1 and @v2.");
    const comparison = ids.map((id) => {
      const version = versions.find((item) => item.id === id);
      return { id, label: `v${versions.length - versions.indexOf(version)}`, duration: version.duration || 0 };
    });
    await message(project, { role: "user", text: input.text || `/compare ${comparison.map((item) => "@" + item.label).join(" ")}`, references: input.references || [] });
    const entry = await message(project, { role: "assistant", comparison });
    await release(project, { ...run, status: "completed", endedAt: now() });
    return entry;
  } catch (error) {
    await release(project, { ...run, status: "failed", endedAt: now() });
    throw error;
  }
}
