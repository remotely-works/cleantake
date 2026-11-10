import { mcp } from "./mcp";
import type { FrameJob } from "./frames";
import { mediaEngineUrl } from "./config";
import * as service from "./service";
import {
  bucket,
  get,
  list,
  ProductError,
  remove,
  save,
  state,
} from "./repository";
import type { Asset, Feedback, MediaFile, Version } from "./types";
import { inspectVideoFile } from "./media-metadata";
import * as workflow from "./workflow";
import * as shares from "./shares";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
export async function api(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const segments = url.pathname
      .replace(/^\/api\/?/, "")
      .split("/")
      .filter(Boolean);
    const [kind, id] = segments;
    const method = request.method;
    if (kind === "shares" && id) {
      if (segments[2] === "view" && method === "GET")
        return json(await shares.sharedView(id, request));
      if (segments[2] === "media" && ["GET", "HEAD"].includes(method)) {
        const file = await shares.sharedMedia(id, request);
        if (file.url.startsWith("/demo/") && !(await bucket().head(file.key))) {
          await bucket().put(
            file.key,
            await readFile(path.join(process.cwd(), "public", file.url)),
            { httpMetadata: { contentType: file.mime } },
          );
        }
        const response = await media(request, file.key);
        response.headers.set("cache-control", "private, no-store");
        return response;
      }
      if (method === "POST") {
        const input = (await request.json()) as Record<string, unknown>;
        if (segments[2] === "unlock") {
          const token = await shares.unlockShare(
            id,
            String(input.password || ""),
          );
          const response = json({ unlocked: true });
          response.headers.append(
            "set-cookie",
            `${shares.shareCookie(id)}=${token}; Path=/api/shares/${id}; HttpOnly; SameSite=Strict; Max-Age=28800${url.protocol === "https:" ? "; Secure" : ""}`,
          );
          return response;
        }
        if (segments[2] === "feedback")
          return json(await shares.sharedFeedback(id, request, input));
      }
      throw new ProductError("Not found", 404);
    }
    if (kind === "mcp") return mcp(request, segments.includes("readonly"));
    if (kind === "jobs") {
      if (method === "GET")
        return json(
          (await list<{ status: string; createdAt: string }>("jobs")).filter(
            (job) =>
              job.status === "pending" ||
              (job.status === "working" &&
                Date.now() - Date.parse(job.createdAt) > 30000),
          ),
        );
      if (method === "POST" && id) {
        const job = await get<FrameJob>("jobs", id);
        if (
          job.status !== "pending" &&
          Date.now() - Date.parse(job.createdAt) < 30000
        )
          return json({ claimed: false }, 409);
        await save("jobs", {
          ...job,
          status: "working",
          createdAt: new Date().toISOString(),
        });
        return json({ claimed: true });
      }
      if (method === "PATCH" && id) {
        const job = await get<FrameJob>("jobs", id);
        const input = (await request.json()) as object;
        await save("jobs", { ...job, ...input, id });
        return json({ saved: true });
      }
    }
    if (kind === "state") return json(await state());
    if (kind === "health")
      return json({ ok: true, storage: "filesystem", database: "postgresql" });
    if (kind === "uploads" && id && method === "PUT")
      return json(await service.transferPart(id, Number(segments[2]), request));
    if (kind === "uploads" && id && method === "GET")
      return json(await service.transferStatus(id));
    if (kind === "uploads" && id && method === "DELETE")
      return json(await service.cancelTransfer(id));
    if (kind === "media") return media(request, segments.slice(1).join("/"));
    if (kind === "upload" && method === "POST") {
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File))
        throw new ProductError("Choose a file to upload");
      const descriptor = await service.uploadFile(file, file.name);
      if (form.get("attachment")) return json(descriptor);
      return json(
        await service.createAsset({
          file: descriptor,
          name: String(form.get("name") || file.name.replace(/\.[^.]+$/, "")),
          folderId: String(form.get("folderId") || "") || null,
          versionOf: String(form.get("versionOf") || "") || undefined,
          thumbnail: String(form.get("thumbnail") || ""),
          duration: Number(form.get("duration") || 0),
          width: Number(form.get("width") || 0),
          height: Number(form.get("height") || 0),
        }),
      );
    }
    if (kind === "files" && id && method === "PUT") {
      const file = await get<MediaFile>("files", segments.slice(1).join("/"));
      if (
        (await list<Version>("versions")).some(
          (version) =>
            version.file.key === file.key && version.status === "ready",
        )
      )
        throw new ProductError(
          "Upload a new version to replace reviewed media",
          409,
        );
      await bucket().put(file.key, request.body, {
        httpMetadata: { contentType: file.mime },
      });
      return json(file);
    }
    if (kind === "transcribe" && method === "POST") {
      const body = (await request.json()) as {
        url?: string;
        transcript?: string;
      };
      const engine = mediaEngineUrl;
      if (engine && body.url) {
        const result = await fetch(engine + "/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: new URL(body.url, url.origin).href }),
        });
        const output = (await result.json()) as {
          transcript?: string;
          error?: string;
        };
        if (!result.ok)
          throw new ProductError(output.error || "Transcription failed", 502);
        return json(output);
      }
      if (body.transcript?.trim())
        return json({
          transcript: body.transcript,
          organized: organizeTranscript(body.transcript),
          provider: "browser-speech-recognition",
        });
      throw new ProductError(
        "No speech transcript was captured. Enable live transcription before recording or add a transcript manually.",
        422,
      );
    }
    const body = ["POST", "PATCH", "PUT"].includes(method)
      ? ((await request.json()) as Record<string, unknown>)
      : {};
    if (kind === "share-links") {
      if (method === "POST") return json(await shares.createShare(body));
      if (method === "PATCH" && id)
        return json(await shares.updateShare(id, body));
    }
    if (kind === "inbox" && id && method === "PATCH")
      return json(
        await workflow.markNotice(
          id,
          await workflow.actorId(request),
          body.read !== false,
        ),
      );
    if (
      kind === "versions" &&
      id &&
      segments[2] === "review" &&
      method === "PATCH"
    )
      return json({ error: "Formal review approvals are retired. Use feedback and project history." }, 410);
    if (kind === "uploads" && method === "POST")
      return json(
        id
          ? await service.finishTransfer(id)
          : await service.startTransfer(
              body as { name: string; size: number; mime: string },
            ),
      );
    if (kind === "import" && method === "POST")
      return json(await service.importUrl(body as { url: string }, url.origin));
    if (kind === "folders") {
      if (method === "POST") return json(await service.createFolder(body));
      if (method === "PATCH" && id)
        return json(await service.updateFolder(id, body));
      if (method === "DELETE" && id)
        return json(await service.deleteFolder(id));
    }
    if (kind === "assets" && id) {
      if (method === "PATCH") return json(await service.updateAsset(id, body));
      if (method === "DELETE")
        return json(
          await service.updateAsset(id, {
            deletedAt: new Date().toISOString(),
          }),
        );
      if (method === "POST" && segments[2] === "merge")
        return json(
          await service.mergeVersions(id, body.sourceIds as string[]),
        );
    }
    if (kind === "versions" && id) {
      if (method === "DELETE") return json(await service.deleteVersion(id));
      if (method === "POST" && segments[2] === "probe") {
        const version = await get<Version>("versions", id);
        return json(
          await service.updateVersion(id, await inspectVideoFile(version.file)),
        );
      }
      if (method === "POST" && segments[2] === "process") {
        const engine = mediaEngineUrl;
        if (!engine)
          throw new ProductError(
            "The native video processor is not connected",
            503,
          );
        return json(await service.processVersion(id, url.origin, engine));
      }
      if (method === "PATCH")
        return json(await service.updateVersion(id, body));
      if (method === "POST" && segments[2] === "split")
        return json(await service.splitVersion(id));
      if (method === "POST" && segments[2] === "files") {
        const version = await get<Version>("versions", id);
        return json(
          await service.updateVersion(id, {
            workingFile: body.file as MediaFile,
          }),
        );
      }
    }
    if (kind === "feedback") {
      if (method === "POST")
        return json(
          await service.postFeedback({
            ...body,
            authorId: await workflow.actorId(request),
          } as Partial<Feedback> & { versionId: string }),
        );
      if (method === "PATCH" && id)
        return json(await service.updateFeedback(id, body));
      if (method === "DELETE" && id)
        return json(await service.deleteFeedback(id));
    }
    if (kind === "labels") {
      if (method === "POST") return json(await service.createLabel(body));
      if (method === "PATCH" && id)
        return json(await service.updateLabel(id, body));
      if (method === "DELETE" && id) return json(await service.deleteLabel(id));
    }
    if (kind === "team" && method === "PATCH")
      return json(await service.updateTeam(body));
    if (kind === "members") {
      if (method === "POST" || method === "PATCH")
        return json(
          await service.saveMember({ ...body, ...(id ? { id } : {}) }),
        );
      if (method === "DELETE" && id && id !== "john") {
        await remove("members", id);
        return json({ deleted: id });
      }
    }
    throw new ProductError("Not found", 404);
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "The request failed" },
      error instanceof ProductError ? error.status : 500,
    );
  }
}
async function media(request: Request, key: string) {
  const range = request.headers.get("range");
  const object = await (
    request.method === "HEAD" ? bucket().head : bucket().get
  )(key, range ? { range: request.headers } : undefined);
  if (!object) return json({ error: "File not found" }, 404);
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", "private, max-age=3600");
  const url = new URL(request.url);
  if (url.searchParams.has("download"))
    headers.set(
      "content-disposition",
      `attachment; filename="${(url.searchParams.get("download") || key.split("/").pop() || "download").replace(/["\r\n]/g, "")}"`,
    );
  if (
    object.range &&
    "offset" in object.range &&
    object.range.offset !== undefined
  ) {
    const length = object.range.length || object.size - object.range.offset;
    headers.set(
      "content-range",
      `bytes ${object.range.offset}-${object.range.offset + length - 1}/${object.size}`,
    );
    headers.set("content-length", String(length));
    return new Response(request.method === "HEAD" ? null : object.body, {
      status: 206,
      headers,
    });
  }
  headers.set("content-length", String(object.size));
  return new Response(request.method === "HEAD" ? null : object.body, {
    headers,
  });
}
export function organizeTranscript(text: string) {
  const cleaned = text
    .replace(/\b(um|uh|you know|like,|sort of)\b[,\s]*/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const sentences = cleaned.match(/[^.!?]+[.!?]*/g) || [cleaned];
  return sentences
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .map(
      (sentence) => `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}`,
    )
    .join("\n\n");
}
