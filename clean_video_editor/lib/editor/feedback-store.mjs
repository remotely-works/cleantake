import { allMessages, listProjects, message, requireIdle } from "./storage.mjs";
import { feedbackEntry } from "./media-projects.mjs";

export async function projectFeedback(rows) {
  const result = new Map(rows.map((row) => [row.id, row]));
  for (const project of (await listProjects()).sort((a, b) => Number(Boolean(b.deletedAt)) - Number(Boolean(a.deletedAt)))) {
    if (!project.mediaVersions) continue;
    const defaultVersion = Object.keys(project.mediaVersions).at(-1);
    for (const entry of await allMessages(project)) {
      if (entry.role === "comment-delete") { result.delete(entry.commentId); continue; }
      if (entry.role !== "comment") continue;
      const versionId = entry.legacyVersionId || Object.keys(project.mediaVersions).find((id) => project.mediaVersions[id].checkpointId === entry.revision) || defaultVersion;
      result.set(entry.id, {
        id: entry.id, versionId, body: entry.text || "", transcript: entry.transcript || "", anchor: entry.anchor || "time",
        timestamp: entry.selection?.time || 0, endTimestamp: entry.selection?.end, tags: entry.tags || [], replyTo: entry.replyTo || null,
        strokes: entry.strokes || [], recording: entry.recordingMedia, visuals: entry.visuals, attachments: entry.attachments || [],
        reviewMoments: entry.reviewMoments, waveform: entry.waveform, recordingDuration: entry.recordingDuration, segments: entry.segments,
        authorId: entry.authorId || `guest:${entry.author || "Guest"}`, createdAt: entry.at, updatedAt: entry.updatedAt || entry.at,
      });
    }
  }
  return [...result.values()];
}
export async function saveProjectFeedback(value) {
  const project = (await listProjects()).find((item) => !item.deletedAt && item.mediaVersions?.[value.versionId]);
  if (!project) return false;
  await requireIdle(project);
  const entry = feedbackEntry(value, project);
  const exists = (await allMessages(project)).some((item) => item.id === value.id);
  await message(project, exists ? { role: "comment-update", commentId: value.id, patch: entry } : entry);
  return true;
}
export async function deleteProjectFeedback(id) {
  for (const project of await listProjects()) {
    if ((await allMessages(project)).some((entry) => entry.id === id && entry.role === "comment")) {
      await requireIdle(project);
      await message(project, { role: "comment-delete", commentId: id });
      return true;
    }
  }
  return false;
}
