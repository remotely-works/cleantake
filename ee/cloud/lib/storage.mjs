import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";

let s3Client = null;
function getS3() {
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
