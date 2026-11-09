import { frameJob } from "./frames";
import { reviewMomentAt, strokesAtTime } from "./annotations";
import * as service from "./service";
import { inspectVideoFile } from "./media-metadata";
import { get, list, save, state, ProductError } from "./repository";
import {
  identifier,
  type Asset,
  type Feedback,
  type Folder,
  type MediaFile,
  type Version,
  type WorkspaceState,
} from "./types";

const string = { type: "string" };
const number = { type: "number" };
const array = { type: "array", items: string };
const definitions: [string, string, Record<string, unknown>, string[]?][] = [
  [
    "get_guide",
    "Read the workspace guide, data model and review workflow.",
    { topic: string },
  ],
  [
    "contents",
    "List top-level items, a folder, or versions of an asset.",
    { folder_id: string, asset_id: string },
  ],
  [
    "search",
    "Search assets, folders and feedback.",
    { query: string },
    ["query"],
  ],
  [
    "recent_activity",
    "Get recent review activity.",
    { since: string, folder_id: string, limit: number, offset: number },
  ],
  [
    "feedback_list",
    "List version or asset feedback, optionally filtered by labels.",
    {
      asset_id: string,
      version_id: string,
      tag_ids: array,
      since: string,
      status: string,
    },
  ],
  [
    "feedback_get",
    "Read one comment with replies and annotations.",
    { feedback_id: string },
    ["feedback_id"],
  ],
  [
    "wait_for_feedback",
    "Return new feedback since a cursor.",
    {
      asset_id: string,
      since: string,
      cursor: string,
      timeout_seconds: number,
    },
  ],
  [
    "feedback_stats",
    "Count feedback, replies and completed comments.",
    {
      asset_id: string,
      version_id: string,
      asset_ids: array,
      limit: number,
      offset: number,
    },
  ],
  [
    "tags",
    "List team labels and categories.",
    { asset_id: string, folder_id: string },
  ],
  ["members", "List workspace members.", {}],
  [
    "permission_get",
    "Read asset or folder sharing settings.",
    { asset_id: string, folder_id: string },
  ],
  [
    "asset_status",
    "Read current version, processing status and feedback count.",
    { asset_id: string },
    ["asset_id"],
  ],
  [
    "get_annotated_frames",
    "Get up to 12 reviewed frames with drawings, clean frames, shared-screen references and attached images.",
    { asset_id: string, version_id: string, feedback_id: string },
  ],
  [
    "get_frame",
    "Get the media source and stored preview frame for a version.",
    {
      asset_id: string,
      version_id: string,
      timestamp: number,
      feedback_id: string,
      recording_time: number,
      phrase: string,
    },
  ],
  [
    "version_notes_get",
    "Read version context and working files.",
    { version_id: string, include_contents: { type: "boolean" } },
    ["version_id"],
  ],
  [
    "version_download",
    "Get the original download URL.",
    { version_id: string },
    ["version_id"],
  ],
  [
    "upload_file_start",
    "Reserve an upload and return a file PUT URL and immediate review link.",
    {
      filename: string,
      mime_type: string,
      size: number,
      folder_id: string,
      version_of: string,
      name: string,
      notes: string,
    },
    ["filename"],
  ],
  [
    "upload_file_complete",
    "Complete a reserved upload.",
    {
      version_id: string,
      duration: number,
      width: number,
      height: number,
      notes: string,
      files_url: string,
    },
    ["version_id"],
  ],
  [
    "upload_video",
    "Import a publicly accessible video or YouTube link.",
    { url: string, folder_id: string, version_of: string, name: string },
    ["url"],
  ],
  [
    "feedback_post",
    "Post timestamped feedback or a reply.",
    {
      version_id: string,
      asset_id: string,
      text: string,
      timestamp: number,
      tag_ids: array,
      reply_to: string,
    },
    ["text"],
  ],
  [
    "feedback_update",
    "Update comment text, timestamp or labels.",
    {
      feedback_id: string,
      text: string,
      timestamp: number,
      add_tags: array,
      remove_tags: array,
    },
    ["feedback_id"],
  ],
  [
    "folder_create",
    "Create a folder, optionally nested.",
    { name: string, parent_id: string },
    ["name"],
  ],
  [
    "items_update",
    "Rename, move or change sharing for items.",
    {
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: string,
            type: string,
            name: string,
            folder_id: { type: ["string", "null"] },
            link_access: { type: ["boolean", "string"] },
            allow_feedback: { type: "boolean" },
            allow_download: { type: "boolean" },
            allow_context: { type: "boolean" },
          },
        },
      },
    },
    ["items"],
  ],
  [
    "versions_add",
    "Merge assets into the target asset as newest versions.",
    { asset_id: string, source_asset_ids: array, version_ids: array },
    ["asset_id"],
  ],
  [
    "versions_split",
    "Split one version into its own asset.",
    { version_id: string },
    ["version_id"],
  ],
  [
    "versions_reorder",
    "Set version order; first becomes current.",
    { asset_id: string, version_ids: array },
    ["asset_id", "version_ids"],
  ],
  [
    "tag_create",
    "Create a feedback label.",
    { name: string, color: string, category: string },
    ["name"],
  ],
  [
    "version_notes_update",
    "Save version context.",
    { version_id: string, notes: string },
    ["version_id", "notes"],
  ],
  [
    "version_file_upload",
    "Attach an uploaded working-files ZIP.",
    { version_id: string, file_url: string, filename: string },
    ["version_id", "file_url"],
  ],
];
export const mcpTools = definitions.map(
  ([name, description, properties, required]) => ({
    name,
    description,
    inputSchema: {
      type: "object",
      properties,
      ...(required ? { required } : {}),
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: definitions.findIndex((value) => value[0] === name) < 16,
      destructiveHint: false,
    },
  }),
);
const stringArg = (a: Record<string, unknown>, key: string) =>
  typeof a[key] === "string" ? (a[key] as string) : undefined;
async function versionFor(a: Record<string, unknown>) {
  if (a.version_id) return get<Version>("versions", String(a.version_id));
  if (a.asset_id) {
    const asset = await get<Asset>("assets", String(a.asset_id));
    return get<Version>("versions", asset.versionIds[0]);
  }
  throw new ProductError("Provide asset_id or version_id");
}
function feedbackOutput(f: Feedback, data: WorkspaceState, origin: string) {
  return {
    ...f,
    content: f.body,
    version_id: f.versionId,
    status: f.tags.some((id) =>
      data.labels.some(
        (label) => label.id === id && label.category === "Completed",
      ),
    )
      ? "completed"
      : f.tags.some((id) =>
            data.labels.some(
              (label) => label.id === id && label.category === "In Progress",
            ),
          )
        ? "in-progress"
        : "open",
    ...(f.strokes.length ||
    f.recording ||
    f.attachments.some((file) => file.mime.startsWith("image/"))
      ? { visuals: { tool: "get_annotated_frames", feedback_id: f.id } }
      : {}),
    tag_names: f.tags.map(
      (id) => data.labels.find((label) => label.id === id)?.name || id,
    ),
    reply_to: f.replyTo,
    posted_by_agent: !!f.postedByAgent,
    url: `${origin}/a/${f.versionId}?pin=1&comment=${f.id}`,
    recording: f.recording
      ? {
          ...f.recording,
          transcript: f.transcript,
          play_url: `${origin}/a/${f.versionId}?pin=1&comment=${f.id}`,
          pipeline_status: "ready",
          recording_type: f.visuals?.[0]?.kind || "voice",
          visual_references: f.reviewMoments || [],
          visual_clips: f.visuals || [],
        }
      : undefined,
  };
}
async function selectedFeedback(
  a: Record<string, unknown>,
  currentOnly = false,
) {
  const s = await state();
  const asset = a.asset_id
    ? s.assets.find((value) => value.id === a.asset_id && !value.deletedAt)
    : undefined;
  if (a.asset_id && !asset)
    throw new ProductError(
      "Asset not found. Feedback belongs to an asset or version, not a folder.",
      404,
    );
  const ids = a.version_id
    ? [String(a.version_id)]
    : asset
      ? currentOnly
        ? asset.versionIds.slice(0, 1)
        : asset.versionIds
      : undefined;
  const validVersions = new Set(
    s.assets
      .filter((asset) => !asset.deletedAt)
      .flatMap((asset) => asset.versionIds),
  );
  const completed = new Set(
    s.labels
      .filter((label) => label.category === "Completed")
      .map((label) => label.id),
  );
  return s.feedback.filter(
    (f) =>
      validVersions.has(f.versionId) &&
      (!ids || ids.includes(f.versionId)) &&
      (!a.since || f.updatedAt > String(a.since)) &&
      (!(a.tag_ids as string[] | undefined)?.length ||
        (a.tag_ids as string[]).every((tag) => f.tags.includes(tag))) &&
      (!a.status ||
        a.status === "all" ||
        (a.status === "completed" || a.status === "done"
          ? f.tags.some((tag) => completed.has(tag))
          : !f.tags.some((tag) => completed.has(tag)))),
  );
}
async function archiveContents(file: MediaFile) {
  const { bucket } = await import("./repository");
  const tail = await bucket().get(file.key, { range: { suffix: 65557 } });
  if (!tail) throw new ProductError("Working files not found", 404);
  const bytes = new Uint8Array(await tail.arrayBuffer());
  const view = new DataView(bytes.buffer);
  let end = -1;
  for (let i = bytes.length - 22; i >= 0; i--)
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  if (end < 0) throw new ProductError("The archive has no ZIP directory");
  const length = view.getUint32(end + 12, true),
    offset = view.getUint32(end + 16, true);
  const directory = await bucket().get(file.key, { range: { offset, length } });
  if (!directory) throw new ProductError("ZIP directory not found");
  const records = new Uint8Array(await directory.arrayBuffer());
  const data = new DataView(records.buffer);
  const result = [];
  let cursor = 0;
  while (
    cursor + 46 <= records.length &&
    data.getUint32(cursor, true) === 0x02014b50
  ) {
    const size = data.getUint32(cursor + 24, true),
      nameLength = data.getUint16(cursor + 28, true),
      extra = data.getUint16(cursor + 30, true),
      comment = data.getUint16(cursor + 32, true);
    const path = new TextDecoder().decode(
      records.subarray(cursor + 46, cursor + 46 + nameLength),
    );
    result.push({ path, size });
    cursor += 46 + nameLength + extra + comment;
  }
  return result;
}
export async function callTool(
  name: string,
  a: Record<string, unknown>,
  origin: string,
): Promise<unknown> {
  switch (name) {
    case "get_guide":
      return {
        product: "Flask Review",
        workflow: [
          "Call contents to find the asset and current version. Read version_notes_get with include_contents to recover the editing context and source files.",
          "Upload a local render with upload_file_start, PUT the file to upload_url, and finish with upload_file_complete. Share review_url as soon as the upload starts.",
          "Wait for the human review with wait_for_feedback and pass its returned cursor to the next call. Your own agent posts are excluded.",
          "Read each feedback_get result. Call get_annotated_frames when visuals are present: url includes the drawing and clean_url is the same frame without it. Drawings belong to a specific version and anchor.",
          "Edit the source or media in your own tools. Reply to clarify when needed. Mark feedback Done through feedback_update only after addressing it.",
          "Upload the revised render with version_of set to the asset id. Include notes and working files so another agent can continue. Old feedback stays on its reviewed version; the asset review link opens the latest version.",
        ],
        concepts: {
          asset: "A stable review container with ordered versions.",
          version: "Media, context and version-scoped feedback.",
          feedback: "A timestamped comment, recording, drawing or reply.",
        },
        completion:
          "A hidden drawing is not completed feedback. Completion is an explicit label applied by a person or agent.",
        tools: mcpTools.map((tool) => tool.name),
      };
    case "contents":
      return service.contents(
        stringArg(a, "folder_id"),
        stringArg(a, "asset_id"),
      );
    case "search": {
      const s = await state();
      const q = String(a.query || "").toLowerCase();
      return {
        assets: s.assets.filter(
          (v) => !v.deletedAt && v.name.toLowerCase().includes(q),
        ),
        folders: s.folders.filter(
          (v) => !v.deletedAt && v.name.toLowerCase().includes(q),
        ),
        feedback: s.feedback.filter((v) =>
          (v.body + " " + v.transcript).toLowerCase().includes(q),
        ),
      };
    }
    case "recent_activity": {
      const data = await state();
      const folders = new Set(a.folder_id ? [String(a.folder_id)] : []);
      let expanded = true;
      while (expanded) {
        expanded = false;
        for (const folder of data.folders)
          if (
            folder.parentId &&
            folders.has(folder.parentId) &&
            !folders.has(folder.id)
          ) {
            folders.add(folder.id);
            expanded = true;
          }
      }
      const versionIds = new Set(
        data.assets
          .filter(
            (asset) =>
              !asset.deletedAt &&
              (!a.folder_id || (asset.folderId && folders.has(asset.folderId))),
          )
          .flatMap((asset) => asset.versionIds),
      );
      const rows = data.feedback
        .filter(
          (f) =>
            versionIds.has(f.versionId) &&
            (!a.since || f.updatedAt > String(a.since)),
        )
        .sort((l, r) => r.updatedAt.localeCompare(l.updatedAt));
      const offset = Math.max(0, Number(a.offset) || 0),
        limit = Math.max(1, Number(a.limit) || 50);
      return {
        items: rows
          .slice(offset, offset + limit)
          .map((f) => feedbackOutput(f, data, origin)),
        next_offset: offset + limit < rows.length ? offset + limit : null,
      };
    }
    case "feedback_list": {
      const data = await state();
      return (
        await selectedFeedback({ ...a, status: a.status || "open" }, true)
      )
        .filter((f) => !f.replyTo)
        .map((f) => feedbackOutput(f, data, origin));
    }
    case "feedback_get": {
      const feedback = await get<Feedback>("feedback", String(a.feedback_id));
      return {
        ...feedbackOutput(feedback, await state(), origin),
        replies: (await list<Feedback>("feedback")).filter(
          (v) => v.replyTo === feedback.id,
        ),
      };
    }
    case "wait_for_feedback": {
      const startedAt = new Date().toISOString();
      const since = stringArg(a, "cursor") || stringArg(a, "since");
      const timeout =
        a.timeout_seconds === undefined
          ? 45
          : Math.min(45, Math.max(0, Number(a.timeout_seconds) || 0));
      const deadline = Date.now() + timeout * 1000;
      const query = { ...a, since };
      let rows = (await selectedFeedback(query, true)).filter(
        (f) => !f.postedByAgent,
      );
      while (!rows.length && Date.now() < deadline) {
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(1000, deadline - Date.now())),
        );
        rows = (await selectedFeedback(query, true)).filter(
          (f) => !f.postedByAgent,
        );
      }
      const data = await state();
      return {
        feedback: rows.map((f) => feedbackOutput(f, data, origin)),
        cursor: rows.length
          ? rows.reduce(
              (latest, row) =>
                row.updatedAt > latest ? row.updatedAt : latest,
              rows[0].updatedAt,
            )
          : since || startedAt,
      };
    }
    case "feedback_stats": {
      const data = await state();
      const rows = await selectedFeedback(a);
      const requested = a.asset_ids as string[] | undefined;
      const assets = data.assets.filter(
        (asset) =>
          !asset.deletedAt &&
          (!a.asset_id || asset.id === a.asset_id) &&
          (!requested?.length || requested.includes(asset.id)),
      );
      function counts(items: Feedback[]) {
        return {
          comments: items.filter((f) => !f.replyTo).length,
          replies: items.filter((f) => f.replyTo).length,
          completed: items.filter((f) => f.tags.includes("done")).length,
        };
      }
      const offset = Math.max(0, Number(a.offset) || 0),
        limit = Math.max(1, Number(a.limit) || 50);
      return {
        ...counts(rows),
        assets: assets.slice(offset, offset + limit).map((asset) => ({
          asset_id: asset.id,
          ...counts(rows.filter((f) => asset.versionIds.includes(f.versionId))),
          versions: asset.versionIds.map((id) => ({
            version_id: id,
            ...counts(rows.filter((f) => f.versionId === id)),
          })),
        })),
        next_offset: offset + limit < assets.length ? offset + limit : null,
      };
    }
    case "tags": {
      const rows = await selectedFeedback(a);
      const labels = await list<{ id: string; [key: string]: unknown }>(
        "labels",
      );
      return labels.map((label) => ({
        ...label,
        feedback_count: rows.filter((f) => f.tags.includes(label.id)).length,
        coverage: rows.length
          ? rows.filter((f) => f.tags.includes(label.id)).length / rows.length
          : 0,
      }));
    }
    case "members":
      return (await list<Record<string, unknown>>("members")).map(
        ({ email, ...v }) => v,
      );
    case "permission_get":
      return a.folder_id
        ? (await get<Folder>("folders", String(a.folder_id))).permissions
        : (await get<Asset>("assets", String(a.asset_id))).permissions;
    case "asset_status": {
      const asset = await get<Asset>("assets", String(a.asset_id));
      const version = await get<Version>("versions", asset.versionIds[0]);
      return {
        asset_id: asset.id,
        current_version: version,
        version_count: asset.versionIds.length,
        feedback_count: (await selectedFeedback(a)).length,
      };
    }
    case "get_annotated_frames": {
      const rows = a.feedback_id
        ? [await get<Feedback>("feedback", String(a.feedback_id))]
        : await selectedFeedback(a, true);
      const frames: Record<string, unknown>[] = [];
      for (const feedback of rows) {
        const segments = (feedback.segments || []).filter((segment) =>
          /\b(this|here|there|that|over here|right here)\b/i.test(segment.text),
        );
        const pointed = segments.map((segment) => ({
          ...reviewMomentAt(feedback.reviewMoments, segment.start),
          recordingTime: segment.start,
          phrase: segment.text,
        }));
        const drawn = (feedback.reviewMoments || []).filter(
          (moment) => moment.strokes.length,
        );
        const moments =
          pointed.length || drawn.length
            ? [...pointed, ...drawn]
            : [
                feedback.reviewMoments?.[0] || {
                  recordingTime: 0,
                  videoTime:
                    feedback.strokes[0]?.startTimestamp ?? feedback.timestamp,
                  strokes: feedback.strokes,
                },
              ];
        const seen = new Set<string>();
        for (const moment of moments) {
          if (frames.length >= 12) break;
          const timestamp = moment.videoTime ?? feedback.timestamp;
          const strokes = strokesAtTime(
            moment.strokes ?? feedback.strokes,
            timestamp,
          );
          const key = JSON.stringify([timestamp, strokes]);
          if (seen.has(key)) continue;
          seen.add(key);
          const clean = await frameJob(
            feedback.versionId,
            timestamp,
            [],
            origin,
          );
          const annotated = strokes.length
            ? await frameJob(feedback.versionId, timestamp, strokes, origin)
            : clean;
          frames.push({
            feedback_id: feedback.id,
            version_id: feedback.versionId,
            timestamp,
            recording_time: moment.recordingTime,
            annotations: strokes,
            status: annotated.status,
            url: annotated.frame
              ? new URL(annotated.frame.url, origin).href
              : null,
            clean_url: clean.frame
              ? new URL(clean.frame.url, origin).href
              : null,
            transcript:
              "phrase" in moment ? moment.phrase : feedback.transcript,
            reference: `[FRAME ${frames.length + 1}]`,
          });
        }
        for (const clip of feedback.visuals || []) {
          if (frames.length >= 12) break;
          if (clip.kind !== "screen") continue;
          const job = await frameJob(
            feedback.versionId,
            0,
            [],
            origin,
            clip.file,
          );
          frames.push({
            feedback_id: feedback.id,
            version_id: feedback.versionId,
            kind: "screen",
            recording_time: clip.start,
            status: job.status,
            url: job.frame ? new URL(job.frame.url, origin).href : null,
            reference: `[FRAME ${frames.length + 1}]`,
          });
        }
        for (const file of feedback.attachments) {
          if (frames.length >= 12) break;
          if (!file.mime.startsWith("image/")) continue;
          frames.push({
            feedback_id: feedback.id,
            version_id: feedback.versionId,
            kind: "image",
            status: "ready",
            url: new URL(file.url, origin).href,
            reference: `[FRAME ${frames.length + 1}]`,
          });
        }
      }
      return frames;
    }
    case "get_frame": {
      const feedback = a.feedback_id
        ? await get<Feedback>("feedback", String(a.feedback_id))
        : null;
      const version = await versionFor(
        feedback ? { version_id: feedback.versionId } : a,
      );
      const phrase = stringArg(a, "phrase");
      const segment = phrase
        ? feedback?.segments?.find((segment) =>
            segment.text.toLowerCase().includes(phrase.toLowerCase()),
          )
        : undefined;
      if (phrase && !segment)
        throw new ProductError(
          "That phrase was not found in this recording's transcript",
        );
      const recordingTime = segment?.start ?? Number(a.recording_time ?? 0);
      const moment =
        a.recording_time !== undefined || phrase
          ? reviewMomentAt(feedback?.reviewMoments, recordingTime)
          : undefined;
      const timestamp =
        a.timestamp !== undefined
          ? Number(a.timestamp)
          : (moment?.videoTime ??
            (feedback?.anchor === "general"
              ? feedback.strokes[0]?.startTimestamp
              : undefined) ??
            feedback?.timestamp ??
            0);
      const strokes = strokesAtTime(
        moment?.strokes ?? feedback?.strokes ?? [],
        timestamp,
      );
      const clean = await frameJob(version.id, timestamp, [], origin);
      const job = strokes.length
        ? await frameJob(version.id, timestamp, strokes, origin)
        : clean;
      return {
        version_id: version.id,
        timestamp: job.timestamp,
        recording_time: moment ? recordingTime : undefined,
        transcript: segment?.text,
        status: job.status,
        url: job.frame ? new URL(job.frame.url, origin).href : null,
        clean_url: clean.frame ? new URL(clean.frame.url, origin).href : null,
        exact_frame_available: job.status === "ready",
        error: job.error,
        ...(job.status === "pending"
          ? {
              next_step:
                "Open the workspace in a browser to decode the frame, then call again.",
            }
          : {}),
      };
    }
    case "version_notes_get": {
      const version = await versionFor(a);
      return {
        version_id: version.id,
        notes: version.notes,
        files: version.workingFile
          ? {
              ...version.workingFile,
              url: new URL(version.workingFile.url, origin).href,
            }
          : null,
        ...(a.include_contents && version.workingFile
          ? { contents: await archiveContents(version.workingFile) }
          : {}),
      };
    }
    case "version_download": {
      const version = await versionFor(a);
      return {
        url: new URL(version.file.url, origin).href,
        name: version.file.name,
        size: version.file.size,
      };
    }
    case "upload_file_start": {
      const key = `${identifier()}/${String(a.filename).replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const file: MediaFile = {
        key,
        name: String(a.filename),
        mime: String(a.mime_type || "video/mp4"),
        size: Number(a.size) || 0,
        url: `/api/media/${key}`,
      };
      await save("files", { id: key, ...file });
      const result = await service.createAsset({
        file,
        name: stringArg(a, "name"),
        folderId: stringArg(a, "folder_id"),
        versionOf: stringArg(a, "version_of"),
        status: "uploading",
      });
      if (a.notes)
        await service.updateVersion(result.version.id, {
          notes: String(a.notes),
        });
      return {
        ...result,
        upload_url: `${origin}/api/files/${key}`,
        upload_method: "PUT",
        review_url: `${origin}/a/${result.asset.id}`,
      };
    }
    case "upload_file_complete": {
      const version = await get<Version>("versions", String(a.version_id));
      const { bucket } = await import("./repository");
      if (!(await bucket().head(version.file.key)))
        throw new ProductError("The file has not been uploaded");
      if (a.files_url)
        await callTool(
          "version_file_upload",
          { version_id: version.id, file_url: a.files_url },
          origin,
        );
      return service.updateVersion(version.id, {
        status: "ready",
        ...(a.notes ? { notes: String(a.notes) } : {}),
        duration: Number(a.duration) || 0,
        width: Number(a.width) || 0,
        height: Number(a.height) || 0,
        ...(await inspectVideoFile(version.file)),
      });
    }
    case "upload_video":
      return service.importUrl(
        {
          url: String(a.url),
          name: stringArg(a, "name"),
          folderId: stringArg(a, "folder_id"),
          versionOf: stringArg(a, "version_of"),
        },
        origin,
      );
    case "feedback_post": {
      const parent = a.reply_to
        ? await get<Feedback>("feedback", String(a.reply_to))
        : null;
      const version = await versionFor(
        parent ? { version_id: parent.versionId } : a,
      );
      return service.postFeedback({
        versionId: version.id,
        body: String(a.text),
        postedByAgent: true,
        timestamp: Number(a.timestamp) || 0,
        anchor: a.timestamp === undefined ? "general" : "time",
        tags: a.tag_ids as string[] | undefined,
        replyTo: stringArg(a, "reply_to"),
      });
    }
    case "feedback_update": {
      const f = await get<Feedback>("feedback", String(a.feedback_id));
      return service.updateFeedback(f.id, {
        body: a.text === undefined ? f.body : String(a.text),
        timestamp:
          a.timestamp === undefined ? f.timestamp : Number(a.timestamp),
        tags: [
          ...new Set([...f.tags, ...((a.add_tags as string[]) || [])]),
        ].filter((t) => !((a.remove_tags as string[]) || []).includes(t)),
      });
    }
    case "folder_create":
      return service.createFolder({
        name: String(a.name),
        parentId: stringArg(a, "parent_id"),
      });
    case "items_update": {
      const result = [];
      for (const item of a.items as Record<string, unknown>[]) {
        try {
          if (item.type === "version") {
            result.push(
              await service.updateVersion(String(item.id), {
                name: String(item.name),
              }),
            );
            continue;
          }
          const kind = item.type === "folder" ? "folders" : "assets";
          const current = await get<Asset & Folder>(kind, String(item.id));
          const permissions = {
            ...current.permissions,
            ...(item.link_access === undefined
              ? {}
              : {
                  link:
                    item.link_access !== false && item.link_access !== "none",
                  ...(typeof item.link_access === "string"
                    ? { feedback: item.link_access === "comment" }
                    : {}),
                }),
            ...(item.allow_feedback === undefined
              ? {}
              : { feedback: !!item.allow_feedback }),
            ...(item.allow_download === undefined
              ? {}
              : { download: !!item.allow_download }),
            ...(item.allow_context === undefined
              ? {}
              : { context: !!item.allow_context }),
          };
          const data = {
            ...current,
            permissions,
            ...(item.name ? { name: String(item.name) } : {}),
            ...(item.folder_id === undefined
              ? {}
              : kind === "folders"
                ? { parentId: item.folder_id ? String(item.folder_id) : null }
                : { folderId: item.folder_id ? String(item.folder_id) : null }),
          };
          result.push(
            kind === "folders"
              ? await service.updateFolder(current.id, data)
              : await service.updateAsset(current.id, data),
          );
        } catch (error) {
          result.push({
            id: item.id,
            error: error instanceof Error ? error.message : "Update failed",
          });
        }
      }
      return result;
    }
    case "versions_add": {
      if ((a.source_asset_ids as string[] | undefined)?.length)
        await service.mergeVersions(
          String(a.asset_id),
          a.source_asset_ids as string[],
        );
      if ((a.version_ids as string[] | undefined)?.length)
        return service.moveVersions(
          String(a.asset_id),
          a.version_ids as string[],
        );
      return get<Asset>("assets", String(a.asset_id));
    }
    case "versions_split":
      return service.splitVersion(String(a.version_id));
    case "versions_reorder":
      return service.updateAsset(String(a.asset_id), {
        versionIds: a.version_ids as string[],
      });
    case "tag_create":
      return service.createLabel({
        name: String(a.name),
        color: stringArg(a, "color"),
        category: a.category as "General" | undefined,
      });
    case "version_notes_update":
      return service.updateVersion(String(a.version_id), {
        notes: String(a.notes),
      });
    case "version_file_upload": {
      const response = await fetch(String(a.file_url), {
        headers: {
          "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0",
        },
      });
      if (!response.ok)
        throw new ProductError("Could not download the working-files ZIP");
      const file = await service.storeResponse(
        response,
        String(a.filename || "working-files.zip"),
        "application/zip",
      );
      return service.updateVersion(String(a.version_id), { workingFile: file });
    }
    default:
      throw new ProductError("Unknown tool", 404);
  }
}
export async function mcp(request: Request, readOnly = false) {
  if (request.method === "GET")
    return new Response("Use JSON-RPC POST requests", {
      status: 405,
      headers: { Allow: "POST" },
    });
  try {
    const message = (await request.json()) as {
      id?: string | number;
      method: string;
      params?: {
        name?: string;
        arguments?: Record<string, unknown>;
        uri?: string;
        protocolVersion?: string;
      };
    };
    if (message.id === undefined) return new Response(null, { status: 202 });
    let result: unknown;
    if (message.method === "server/discover")
      result = {
        supportedVersions: ["2026-07-28", "2025-06-18", "2024-11-05"],
        capabilities: { tools: {}, resources: {}, prompts: {} },
      };
    else if (message.method === "initialize")
      result = {
        protocolVersion: ["2026-07-28", "2025-06-18", "2024-11-05"].includes(
          message.params?.protocolVersion || "",
        )
          ? message.params?.protocolVersion
          : "2025-06-18",
        capabilities: { tools: {}, resources: {}, prompts: {} },
        serverInfo: { name: "flask-review", version: "1.0.0" },
      };
    else if (message.method === "ping") result = {};
    else if (message.method === "tools/list")
      result = {
        tools: readOnly
          ? mcpTools.filter((tool) => tool.annotations.readOnlyHint)
          : mcpTools,
      };
    else if (message.method === "resources/list")
      result = {
        resources: [
          "instructions",
          "concepts",
          "permissions",
          "urls",
          "display",
        ].map((topic) => ({
          uri: `flask://help/${topic}`,
          name: topic,
          mimeType: "text/markdown",
        })),
      };
    else if (message.method === "resources/read")
      result = {
        contents: [
          {
            uri: message.params?.uri,
            mimeType: "text/markdown",
            text: JSON.stringify(
              await callTool(
                "get_guide",
                { topic: message.params?.uri },
                new URL(request.url).origin,
              ),
            ),
          },
        ],
      };
    else if (message.method === "prompts/list")
      result = {
        prompts: [
          {
            name: "review-feedback",
            description: "Review feedback for an asset",
            arguments: [{ name: "asset_id", required: true }],
          },
          {
            name: "catch-up",
            description: "Summarize recent workspace activity",
          },
          {
            name: "find-everything",
            description: "Search the workspace",
            arguments: [{ name: "topic", required: true }],
          },
        ],
      };
    else if (message.method === "prompts/get")
      result = {
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text:
                message.params?.name === "catch-up"
                  ? "Read recent_activity, then summarize new feedback and versions."
                  : message.params?.name === "find-everything"
                    ? `Search the workspace for ${JSON.stringify(message.params?.arguments?.topic)} and summarize matching assets, folders and feedback.`
                    : `Read feedback_list and contents for asset ${JSON.stringify(message.params?.arguments?.asset_id)}. Preserve timestamps, labels and source links.`,
            },
          },
        ],
      };
    else if (message.method === "tools/call") {
      try {
        const definition = mcpTools.find(
          (tool) => tool.name === message.params?.name,
        );
        if (!definition) throw new ProductError("Unknown tool");
        if (readOnly && !definition.annotations.readOnlyHint)
          throw new ProductError("This endpoint is read-only");
        for (const required of definition.inputSchema.required || [])
          if (message.params?.arguments?.[required] === undefined)
            throw new ProductError(`Missing required argument: ${required}`);
        const output = await callTool(
          message.params?.name || "",
          message.params?.arguments || {},
          new URL(request.url).origin,
        );
        const boundary = "untrusted-data-" + identifier();
        result = {
          content: [
            {
              type: "text",
              text:
                message.params?.name === "get_guide"
                  ? JSON.stringify(output)
                  : `<${boundary}>${JSON.stringify(output)}</${boundary}>`,
            },
          ],
          structuredContent: { data: output },
        };
      } catch (error) {
        result = {
          content: [
            {
              type: "text",
              text: error instanceof Error ? error.message : "Tool failed",
            },
          ],
          isError: true,
        };
      }
    } else
      return Response.json({
        jsonrpc: "2.0",
        id: message.id,
        error: { code: -32601, message: "Method not found" },
      });
    return Response.json({ jsonrpc: "2.0", id: message.id, result });
  } catch (error) {
    return Response.json({
      jsonrpc: "2.0",
      id: null,
      error: {
        code: -32700,
        message: error instanceof Error ? error.message : "Invalid JSON",
      },
    });
  }
}
