import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

let s3Client = null;
function getS3() {
  if (process.env.CLEANTAKE_STORAGE === 'local') {
    if (!process.env.LOCAL_STORAGE_DIR) throw new Error('Local storage requires LOCAL_STORAGE_DIR');
    return null;
  }
  if (!process.env.S3_BUCKET) return null;
  if (!s3Client) {
    s3Client = new S3Client({
      region: process.env.S3_REGION || "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      credentials: process.env.S3_ACCESS_KEY_ID
        ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "" }
        : undefined,
    });
  }
  return s3Client;
}

function localRoot() {
  if (process.env.LOCAL_STORAGE_DIR) return path.resolve(process.env.LOCAL_STORAGE_DIR);
  if (process.env.VERCEL) return "/tmp/cleantake-cloud-storage";
  return path.resolve(process.cwd(), ".cloud-storage");
}

function safeStoragePath(key) {
  const clean = String(key).replace(/^\/+/, "");
  if (!clean || clean.includes("..") || clean.includes("\\")) throw new Error(`Invalid storage key: ${key}`);
  const target = path.resolve(localRoot(), clean);
  if (!target.startsWith(localRoot() + path.sep)) throw new Error(`Storage key escapes root: ${key}`);
  return target;
}

export function sha256Hex(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

export async function putObject(key, buffer, contentType = "application/octet-stream") {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const client = getS3();
  if (client) {
    await client.send(new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key,
      Body: bytes,
      ContentType: contentType,
    }));
  } else {
    const file = safeStoragePath(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
  return { key, sha256: sha256Hex(bytes), size: bytes.length };
}

export async function getObject(key) {
  const client = getS3();
  if (client) {
    const res = await client.send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
    const chunks = [];
    for await (const chunk of res.Body) chunks.push(chunk);
    return Buffer.concat(chunks);
  }
  return readFile(safeStoragePath(key));
}

export async function removeUploadPart(key) {
  if (!/^orgs\/[^/]+\/project-uploads\/[^/]+\/[a-f0-9]{32}\/[a-f0-9]{64}$/.test(key)) throw new Error('Invalid upload part');
  const client = getS3();
  if (client) await client.send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
  else await rm(safeStoragePath(key), { force: true });
}

export function videoResponse(key, request) {
  return fileResponse(key, request, { 'Content-Type': 'video/mp4' });
}

export async function fileResponse(key, request, metadata) {
  const headers = new Headers({ ...metadata, "Accept-Ranges": "bytes", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" });
  const range = request?.headers.get("range");
  const parts = range?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (!parts || !(parts[1] || parts[2]))) return new Response(null, { status: 416 });
  const client = getS3();
  if (client) {
    try {
      const file = await client.send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Range: range ?? undefined }), { abortSignal: request?.signal });
      headers.set("Content-Length", String(file.ContentLength));
      if (file.ContentRange) headers.set("Content-Range", file.ContentRange);
      return new Response(file.Body.transformToWebStream(), { status: file.ContentRange ? 206 : 200, headers });
    } catch (error) {
      if (error.$metadata?.httpStatusCode === 416) return new Response(null, { status: 416 });
      throw error;
    }
  }
  const file = safeStoragePath(key);
  const { size } = await stat(file);
  const start = parts && !parts[1] ? Math.max(0, size - Number(parts[2])) : Number(parts?.[1] || 0);
  const end = parts?.[1] && parts[2] ? Math.min(Number(parts[2]), size - 1) : size - 1;
  if (range && (start > end || start >= size)) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  if (range) headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(size ? Readable.toWeb(createReadStream(file, { start, end, signal: request?.signal })) : null, { status: range ? 206 : 200, headers });
}
