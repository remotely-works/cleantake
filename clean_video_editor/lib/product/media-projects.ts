import { saveShare } from "../editor/shares.mjs";
import { json, meta } from "../editor/storage.mjs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { importMediaProject } from "../editor/media-projects.mjs";
import { get, list, save, bucket } from "./repository";
import type { Asset, Feedback, Member, Version } from "./types";

export async function openMediaProject(id: string) {
  let asset: Asset;
  const assets = await list<Asset>("assets");
  asset = assets.find((item) => item.id === id)!;
  if (!asset) asset = await get<Asset>("assets", (await get<Version>("versions", id)).assetId);
  if (asset.deletedAt) throw new Error("Asset has been deleted");
  const versions = (await list<Version>("versions")).filter((version) => asset.versionIds.includes(version.id));
  const project = await importMediaProject(asset, versions, async (file: Version["file"]) => {
    const object = await bucket().get(file.key);
    if (object) return Buffer.from(await object.arrayBuffer());
    if (file.url.startsWith("/demo/") && !file.url.includes("..")) return readFile(path.join(process.cwd(), "public", file.url));
    throw new Error("Original media is unavailable");
  }, (await list<Feedback>("feedback")).filter((item) => versions.some((version) => version.id === item.versionId)), await list<Member>("members"));
  if (project) {
    await save("assets", { ...asset, projectId: project.id });
    const known = new Set(((await json(meta(project, "shares.json"))) || []).map((link: { id: string }) => link.id));
    for (const link of await list<Record<string, unknown> & { id: string; assetId: string; versionId?: string; allowComments?: boolean }>("shareLinks")) {
      if (link.assetId !== asset.id || known.has(link.id)) continue;
      await saveShare(project, { ...link, access: link.allowComments === false ? "view" : "comment", checkpointId: link.versionId ? project.mediaVersions[link.versionId]?.checkpointId : null });
    }
  }
  return project;
}
