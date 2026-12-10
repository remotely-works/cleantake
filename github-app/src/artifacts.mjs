const kinds = {
  video: { extension: "mp4", type: "video/mp4", hash: "videoSha256" },
  thumbnail: { extension: "jpg", type: "image/jpeg", hash: "thumbnailSha256" },
};
const maxBytes = 95 * 1024 * 1024;

export function artifactKey(job, kind, sha256) {
  if (job.cloudStorage) return `pr-videos/${job.id}/${sha256}.${kinds[kind].extension}`;
  return `${job.repository.replace("/", "-")}/pr-${job.number}/${job.headSha}/${sha256}.${kinds[kind].extension}`;
}

/**
 * Stores one artifact for a running job in the private R2 bucket. R2 rejects the write when the
 * body's SHA-256 differs from the `X-Cleantake-Sha256` header.
 */
export async function storeArtifact(request, env, job, kind) {
  const sha256 = request.headers.get("x-cleantake-sha256") ?? "";
  const length = Number(request.headers.get("content-length"));
  if (!kinds[kind] || !/^[a-f0-9]{64}$/.test(sha256)) return new Response("Invalid artifact", { status: 400 });
  if (!Number.isSafeInteger(length) || length < 1 || length > maxBytes) return new Response("Artifact size must be 1 byte to 95 MiB", { status: 413 });
  try {
    await (job.cloudStorage ? env.CLOUD_VIDEOS : env.VIDEOS).put(artifactKey(job, kind, sha256), request.body, { sha256, httpMetadata: { contentType: kinds[kind].type, cacheControl: "private, max-age=3600" } });
  } catch { return Response.json({ error: `The ${kind} did not match its SHA-256 or could not be stored.` }, { status: 422 }); }
  return Response.json({ stored: kind });
}

/** Throws unless both artifacts named by `result` exist in R2 for this job. */
export async function verifyArtifacts(env, job, result) {
  for (const kind of Object.keys(kinds)) {
    const sha256 = result[kinds[kind].hash];
    if (!/^[a-f0-9]{64}$/.test(sha256 ?? "") || !(await (job.cloudStorage ? env.CLOUD_VIDEOS : env.VIDEOS).head(artifactKey(job, kind, sha256)))) throw new Error(`The ${kind} was not uploaded to private storage.`);
  }
}

/** Streams an artifact of a ready job from R2, honoring Range requests for video seeking. */
export async function serveArtifact(request, env, job, kind) {
  const object = await (job.cloudStorage ? env.CLOUD_VIDEOS : env.VIDEOS).get(artifactKey(job, kind, job.result[kinds[kind].hash]), { range: request.headers, onlyIf: request.headers });
  if (!object) return new Response("Artifact not found", { status: 404 });
  const headers = new Headers({ "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes", ETag: object.httpEtag });
  object.writeHttpMetadata(headers);
  if (!("body" in object)) return new Response(null, { status: 304, headers });
  if (object.range && request.headers.has("range")) {
    const offset = object.range.offset ?? object.size - object.range.suffix;
    const length = object.range.length ?? object.size - offset;
    headers.set("Content-Range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
    headers.set("Content-Length", String(length));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set("Content-Length", String(object.size));
  return new Response(object.body, { headers });
}
